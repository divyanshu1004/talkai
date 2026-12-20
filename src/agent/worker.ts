import "dotenv/config";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import {
  cli,
  defineAgent,
  ServerOptions,
  voice,
  type JobContext,
} from "@livekit/agents";
import * as google from "@livekit/agents-plugin-google";
import { eq } from "drizzle-orm";
import JSONL from "jsonl-parse-stringify";
import { db } from "../db";
import { agents, meetings } from "../db/schema";

interface MeetingMetadata {
  meetingId: string;
  meetingName: string;
  agentId: string;
  agentName: string;
  instructions: string;
}

interface TranscriptEntry {
  speaker_id: string;
  type: string;
  text: string;
  start_ts: number;
  stop_ts: number;
}

const SUMMARY_SYSTEM_PROMPT = `
You are an expert summarizer. You write readable, concise, simple content. You are given a transcript of a meeting and you need to summarize it.

Use the following markdown structure for every output:

### Overview
Provide a detailed, engaging summary of the session's content. Focus on major topics, user workflows, and any key takeaways. Write in a narrative style, using full sentences.

### Notes
Break down key content into thematic sections. Each section should summarize key points, actions, or decisions in bullet format.
`.trim();

async function loadMeetingContext(ctx: JobContext): Promise<{
  meetingId: string;
  agentId: string;
  agentName: string;
  userId: string;
  instructions: string;
} | null> {
  const roomName = ctx.room.name ?? "";
  let parsed: Partial<MeetingMetadata> = {};

  if (ctx.room.metadata) {
    try {
      parsed = JSON.parse(ctx.room.metadata) as Partial<MeetingMetadata>;
    } catch {
      parsed = {};
    }
  }

  const meetingId = parsed.meetingId || roomName;
  if (!meetingId) return null;

  const [existingMeeting] = await db
    .select()
    .from(meetings)
    .where(eq(meetings.id, meetingId));

  if (!existingMeeting) return null;

  const [existingAgent] = await db
    .select()
    .from(agents)
    .where(eq(agents.id, existingMeeting.agentId));

  if (!existingAgent) return null;

  return {
    meetingId: existingMeeting.id,
    agentId: existingAgent.id,
    agentName: parsed.agentName || existingAgent.name,
    userId: existingMeeting.userId,
    instructions: parsed.instructions || existingAgent.instructions,
  };
}

function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof (part as { text: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .join(" ")
      .trim();
  }
  return "";
}

async function generateSummary(
  items: TranscriptEntry[],
  agentId: string,
  agentName: string
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || items.length === 0) {
    return "No summary could be generated from this session.";
  }

  const formattedTranscript = items
    .map((item) => `${item.speaker_id === agentId ? agentName : "User"}: ${item.text}`)
    .join("\n");

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: `Summarize the following meeting transcript:\n\n${formattedTranscript}`,
    config: {
      systemInstruction: SUMMARY_SYSTEM_PROMPT,
    },
  });

  return response.text?.trim() || "No summary could be generated from this session.";
}

export default defineAgent({
  entry: async (ctx: JobContext) => {
    await ctx.connect();

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is missing in .env");
    }

    const meetingCtx = await loadMeetingContext(ctx);
    const instructions =
      meetingCtx?.instructions ||
      "You are a helpful, friendly, and concise AI voice assistant.";
    const agentId = meetingCtx?.agentId || "ai-agent";
    const agentName = meetingCtx?.agentName || "AI Assistant";
    const userId = meetingCtx?.userId || "user";
    const meetingId = meetingCtx?.meetingId || ctx.room.name || "";

    const sessionStartMs = Date.now();
    const transcriptItems: TranscriptEntry[] = [];
    let finalized = false;

    const finalizeMeeting = async () => {
      if (finalized || !meetingId) return;
      finalized = true;

      try {
        const jsonlTranscript =
          transcriptItems.length > 0 ? JSONL.stringify(transcriptItems) : null;

        let summary = "No conversation was recorded during this meeting.";
        if (transcriptItems.length > 0) {
          try {
            summary = await generateSummary(transcriptItems, agentId, agentName);
          } catch (summaryErr) {
            console.error(
              `[agent] Failed to generate summary for ${meetingId}:`,
              summaryErr
            );
            summary =
              "Transcript saved, but summary generation failed. Please try again later.";
          }
        }

        await db
          .update(meetings)
          .set({
            status: "completed",
            endedAt: new Date(),
            ...(jsonlTranscript ? { transcriptUrl: jsonlTranscript } : {}),
            summary,
          })
          .where(eq(meetings.id, meetingId));

        console.log(
          `[agent] Finalized meeting ${meetingId} with ${transcriptItems.length} transcript turns.`
        );
      } catch (err) {
        console.error(`[agent] Failed to finalize meeting ${meetingId}:`, err);
      }
    };

    if (meetingId) {
      await db
        .update(meetings)
        .set({ status: "active", startedAt: new Date() })
        .where(eq(meetings.id, meetingId));
    }

    const realtimeModel = new google.realtime.RealtimeModel({
      apiKey,
      ...(process.env.GEMINI_LIVE_MODEL
        ? { model: process.env.GEMINI_LIVE_MODEL }
        : {}),
      voice: "Puck",
      instructions,
    });

    const session = new voice.AgentSession({
      llm: realtimeModel,
    });

    const recordTurn = (role: "user" | "assistant", text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const last = transcriptItems[transcriptItems.length - 1];
      const speakerId = role === "assistant" ? agentId : userId;
      if (last && last.speaker_id === speakerId && last.text === cleaned) {
        return;
      }
      const elapsed = Math.max(0, Date.now() - sessionStartMs);
      transcriptItems.push({
        speaker_id: speakerId,
        type: "text",
        text: cleaned,
        start_ts: elapsed,
        stop_ts: elapsed,
      });
      console.log(`[agent] Transcript (${role}): ${cleaned.slice(0, 80)}`);
    };

    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
      const item = ev.item;
      if (item.type !== "message") return;
      if (item.role !== "user" && item.role !== "assistant") return;

      const text =
        (item as { textContent?: string }).textContent ??
        extractMessageText(item.content);
      recordTurn(item.role, text);
    });

    session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
      if (ev.isFinal && ev.transcript) {
        recordTurn("user", ev.transcript);
      }
    });

    session.on(voice.AgentSessionEventTypes.Close, async () => {
      await finalizeMeeting();
    });

    ctx.room.on("participantDisconnected", async () => {
      if (ctx.room.remoteParticipants.size === 0) {
        console.log(
          `[agent] All participants left room ${meetingId}; finalizing now.`
        );
        await finalizeMeeting();
        ctx.shutdown("all_participants_left");
      }
    });

    ctx.addShutdownCallback(async () => {
      await finalizeMeeting();
    });

    const agent = new voice.Agent({
      instructions,
    });

    await session.start({
      agent,
      room: ctx.room,
      record: false,
    });

    // Greet the user as soon as the agent enters the room
    await session.generateReply({
      instructions: `Greet the user briefly as ${agentName} and ask how you can help them today.`,
    });
  },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  cli.runApp(
    new ServerOptions({
      agent: fileURLToPath(import.meta.url),
    })
  );
}
