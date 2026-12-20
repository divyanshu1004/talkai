"use client";

import Link from "next/link";
import Image from "next/image";
import {
  BarVisualizer,
  ControlBar,
  RoomAudioRenderer,
  useLocalParticipant,
  useVoiceAssistant,
  VideoTrack,
  useTracks,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { BotIcon, UserIcon } from "lucide-react";

interface Props {
  meetingName: string;
}

const STATE_LABELS: Record<string, string> = {
  disconnected: "Waiting for AI agent...",
  connecting: "Connecting AI agent...",
  initializing: "Initializing AI agent...",
  listening: "Listening...",
  thinking: "Thinking...",
  speaking: "Speaking...",
};

export const CallActive = ({ meetingName }: Props) => {
  const { state, audioTrack } = useVoiceAssistant();
  const { localParticipant } = useLocalParticipant();
  const cameraTracks = useTracks([Track.Source.Camera]);
  const localCamTrack = cameraTracks.find(
    (t) => t.participant.identity === localParticipant.identity
  );

  const agentStatusLabel = STATE_LABELS[state] ?? "Connected";

  return (
    <div className="flex flex-col justify-between p-4 h-screen text-white bg-radial from-sidebar-accent to-sidebar">
      <div className="bg-[#101213] rounded-full px-5 py-3 flex gap-4 items-center">
        <Link
          href="/meetings"
          className="flex items-center justify-center p-1 bg-white/10 rounded-full w-fit"
        >
          <Image src="/logo.svg" alt="Logo" width={22} height={22} />
        </Link>
        <h4 className="text-base font-medium truncate">{meetingName}</h4>
        <span className="ml-auto text-xs text-emerald-400 font-medium">
          {agentStatusLabel}
        </span>
      </div>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 py-4 min-h-0">
        {/* AI Agent Tile */}
        <div className="bg-[#101213] rounded-2xl border border-white/10 flex flex-col items-center justify-center gap-4 p-6">
          <div className="size-20 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
            <BotIcon className="size-10 text-emerald-400" />
          </div>
          <p className="text-base font-medium">AI Agent</p>
          <div className="h-16 w-48 flex items-center justify-center">
            <BarVisualizer
              state={state}
              barCount={5}
              trackRef={audioTrack}
              className="w-full h-full"
            />
          </div>
          <p className="text-xs text-white/60">{agentStatusLabel}</p>
        </div>

        {/* Local User Tile */}
        <div className="bg-[#101213] rounded-2xl border border-white/10 flex flex-col items-center justify-center overflow-hidden relative min-h-[240px]">
          {localCamTrack ? (
            <VideoTrack
              trackRef={localCamTrack}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="size-20 rounded-full bg-white/10 flex items-center justify-center">
                <UserIcon className="size-10 text-white/70" />
              </div>
              <p className="text-sm text-white/70">
                {localParticipant.name || "You"}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-[#101213] rounded-full px-4 py-1 flex justify-center">
        <ControlBar variation="minimal" controls={{ leave: true, screenShare: true, chat: false }} />
      </div>

      <RoomAudioRenderer />
    </div>
  );
};
