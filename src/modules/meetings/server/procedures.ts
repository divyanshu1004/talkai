import z from "zod";
import {db} from "@/db";
import { meetings, agents, user } from "@/db/schema";
import { and, count, desc, eq, getTableColumns, ilike, inArray, sql } from "drizzle-orm";
import { createTRPCRouter,premiumProcedure,protectedProcedure } from "@/trpc/init";
import { MIN_PAGE_SIZE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, DEFAULT_PAGE } from "@/constants";
import { TRPCError } from "@trpc/server";
import { meetingsInsertSchema, meetingsUpdateSchema  } from "../schema";
import { MeetingStatus, StreamTranscriptItem } from "../types";
import {
  createLiveKitMeetingRoom,
  createLiveKitParticipantToken,
} from "@/lib/livekit";
import { generateAvatarUri } from "@/lib/avatar";
import JSONL from "jsonl-parse-stringify";
import { streamChat } from "@/lib/stream-chat";

export const meetingsRouter = createTRPCRouter({
  generateChatToken: protectedProcedure.mutation(async ({ctx})=>{
    const token = streamChat.createToken(ctx.auth.user.id);
    await streamChat.upsertUser({
      id: ctx.auth.user.id,
      name: ctx.auth.user.name,
      role: "admin",
      image:
        ctx.auth.user.image ??
        generateAvatarUri({ seed: ctx.auth.user.name, variant: "initials" }),
    });
    return token;
  }),
  getTranscript: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async({input, ctx})=>{
      const [existingMeeting] = await db
      .select()
      .from(meetings)
      .where(
        and(
          eq(meetings.id, input.id),
          eq(meetings.userId, ctx.auth.user.id)
        ),
      );
      if(!existingMeeting){
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: "Meeting not found",
        });
      }
      if (!existingMeeting.transcriptUrl) {
        return [];
      }

      const rawTranscript = existingMeeting.transcriptUrl.trim();
      const transcript = await (
        rawTranscript.startsWith("http://") || rawTranscript.startsWith("https://")
          ? fetch(rawTranscript).then((res) => res.text())
          : Promise.resolve(rawTranscript)
      )
        .then((text) => JSONL.parse<StreamTranscriptItem>(text))
        .catch(() => {
          return [];
        });

      if (transcript.length === 0) {
        return [];
      }

      const speakerIds = [
        ...new Set(transcript.map((item) => item.speaker_id).filter(Boolean)),
      ];

      if (speakerIds.length === 0) {
        return transcript.map((item) => ({
          ...item,
          user: {
            name: "Unknown",
            image: generateAvatarUri({ seed: "Unknown", variant: "initials" }),
          },
        }));
      }

      const userSpeakers = await db
        .select()
        .from(user)
        .where(inArray(user.id, speakerIds))
        .then((users) =>
          users.map((user)=> ({
            ...user,
            image:
              user.image ??
              generateAvatarUri({seed: user.name, variant: "initials"}),
          }))
        );
      const agentSpeakers = await db
        .select()
        .from(agents)
        .where(inArray(agents.id, speakerIds))
        .then((agents) =>
          agents.map((agent) => ({
            ...agent,
            image: generateAvatarUri({
              seed: agent.name,
              variant: "botttsNeutral",
            }),
          }))
        );

      const speakers = [...userSpeakers, ...agentSpeakers];

      const transcriptWithSpeakers = transcript.map((item) => {
        const speaker = speakers.find((speaker) => speaker.id === item.speaker_id);
        if (!speaker) {
          return {
            ...item,
            user: {
              name: "Unknown",
              image: generateAvatarUri({seed: "Unknown", variant: "initials"}),
            },
          };
        }
        return {
          ...item,
          user: {
            name: speaker.name,
            image: speaker.image,
          },
        };
      });
      return transcriptWithSpeakers;
    }),
  generateToken: protectedProcedure
    .input(z.object({ meetingId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [existingMeeting] = await db
        .select({
          ...getTableColumns(meetings),
          agent: agents,
        })
        .from(meetings)
        .innerJoin(agents, eq(agents.id, meetings.agentId))
        .where(
          and(
            eq(meetings.id, input.meetingId),
            eq(meetings.userId, ctx.auth.user.id)
          )
        );

      if (!existingMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Meeting not found",
        });
      }

      // Ensure the LiveKit room exists with up-to-date metadata (also supports older meetings)
      await createLiveKitMeetingRoom({
        meetingId: existingMeeting.id,
        meetingName: existingMeeting.name,
        agentId: existingMeeting.agent.id,
        agentName: existingMeeting.agent.name,
        instructions: existingMeeting.agent.instructions,
      });

      const userImage =
        ctx.auth.user.image ??
        generateAvatarUri({ seed: ctx.auth.user.name, variant: "initials" });

      return createLiveKitParticipantToken({
        roomName: existingMeeting.id,
        identity: ctx.auth.user.id,
        name: ctx.auth.user.name || "User",
        metadata: JSON.stringify({ role: "user", image: userImage }),
      });
    }),
  markActive: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [updatedMeeting] = await db
        .update(meetings)
        .set({
          status: "active",
          startedAt: new Date(),
        })
        .where(
          and(
            eq(meetings.id, input.id),
            eq(meetings.userId, ctx.auth.user.id),
            eq(meetings.status, "upcoming")
          )
        )
        .returning();

      return updatedMeeting ?? null;
    }),
  markProcessing: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [updatedMeeting] = await db
        .update(meetings)
        .set({
          status: "processing",
          endedAt: new Date(),
        })
        .where(
          and(
            eq(meetings.id, input.id),
            eq(meetings.userId, ctx.auth.user.id),
            eq(meetings.status, "active")
          )
        )
        .returning();

      return updatedMeeting ?? null;
    }),
    remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async({ctx, input})=>{
      const [removedMeeting] = await db
      .delete(meetings)
      .where(
        and(
          eq(meetings.id, input.id),
          eq(meetings.userId, ctx.auth.user.id)
        ),
      )
      .returning();
  
      if(!removedMeeting){
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: "Meeting not found",
        });
      }
  
      return removedMeeting;
  
    }),

    update: protectedProcedure
    .input(meetingsUpdateSchema)
    .mutation(async({ctx, input})=>{
      const { id, ...updateData } = input;

      const [existingAgent] = await db
        .select()
        .from(agents)
        .where(
          and(
            eq(agents.id, updateData.agentId),
            eq(agents.userId, ctx.auth.user.id)
          )
        );

      if (!existingAgent) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Agent not found',
        });
      }

      const [updatedMeeting] = await db
      .update(meetings)
      .set(updateData)
      .where(
        and(
          eq(meetings.id, id),
          eq(meetings.userId, ctx.auth.user.id)
        ),
      )
      .returning();
  
      if(!updatedMeeting){
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: "Meeting not found",
        });
      }
  
      return updatedMeeting;
  
    }),

  create : premiumProcedure("meetings")
  .input(meetingsInsertSchema)
  .mutation(async({input,ctx})=>{
    const [existingAgent] = await db
      .select()
      .from(agents)
      .where(
        and(
          eq(agents.id, input.agentId),
          eq(agents.userId, ctx.auth.user.id)
        )
      );

    if (!existingAgent) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Agent not found',
      });
    }

    const [createdMeeting] = await db
    .insert(meetings)
    .values({
      ...input,
      userId : ctx.auth.user.id,
    })
    .returning();

  await createLiveKitMeetingRoom({
    meetingId: createdMeeting.id,
    meetingName: createdMeeting.name,
    agentId: existingAgent.id,
    agentName: existingAgent.name,
    instructions: existingAgent.instructions,
  });

  return createdMeeting;
  }),

  getOne: protectedProcedure.input(z.object({ id: z.string() })).query(async({input, ctx})=>{
    const [existingMeeting] = await db
    .select({
      ...getTableColumns(meetings),
      agent:agents,
      duration: sql<number>`EXTRACT(EPOCH FROM(ended_at- started_at))`.as("duration"),
    })
    .from(meetings)
    .innerJoin(agents, eq(agents.id, meetings.agentId))
    .where(
        and(
            eq(meetings.id, input.id),
            eq(meetings.userId, ctx.auth.user.id),
        )
    )
    if(!existingMeeting){
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Meeting not found'
      });
    }

    return existingMeeting;
    }),
 
  getMany: protectedProcedure
    .input(
      z.object({
        page: z.number().default(DEFAULT_PAGE),
        pageSize: z
          .number()
          .min(MIN_PAGE_SIZE)
          .max(MAX_PAGE_SIZE)
          .default(DEFAULT_PAGE_SIZE),
        search: z.string().nullish(),
        status: z
          .enum([
            MeetingStatus.Upcoming,
            MeetingStatus.Active,
            MeetingStatus.Completed,
            MeetingStatus.Processing,
            MeetingStatus.Cancelled,
          ])
          .nullish(),
        agentId: z.string().nullish(),
      })
    )
    .query(async({ctx, input})=>{
      const { search, page , pageSize, status, agentId } = input;
      const data = await db
      .select({
        ...getTableColumns(meetings),
        agent: agents,
        duration: sql<number>`EXTRACT(EPOCH FROM(ended_at- started_at))`.as("duration"),
      })
      .from(meetings)
      .innerJoin(agents, eq(agents.id, meetings.agentId))
      .where(
        and(
          eq(meetings.userId, ctx.auth.user.id),
          search ? ilike(meetings.name, `%${search}%`)  : undefined,
          status ? eq(meetings.status, status) : undefined,
          agentId ? eq(meetings.agentId, agentId) : undefined,
        )
      )
      .orderBy(desc(meetings.createdAt), desc(meetings.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

      const [total] = await db
      .select({ count: count()})
      .from(meetings)
      .where(
        and(
          eq(meetings.userId, ctx.auth.user.id),
          search ? ilike(meetings.name, `%${search}%`)  : undefined,
          status ? eq(meetings.status, status) : undefined,
          agentId ? eq(meetings.agentId, agentId) : undefined,          
        )
      );

      const totalPages = Math.ceil(total.count / pageSize);
      
      return {
        items:data,
        total: total.count,
        totalPages,
      }
    }),  
});
