"use client";

import { useState } from "react";
import { LiveKitRoom, type LocalUserChoices } from "@livekit/components-react";
import { useMutation } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { CallLobby } from "./call-lobby";
import { CallActive } from "./call-active";
import { CallEnded } from "./call-ended";

interface Props {
  meetingId: string;
  meetingName: string;
  userName: string;
  token: string;
  serverUrl: string;
}

export const CallUI = ({
  meetingId,
  meetingName,
  userName,
  token,
  serverUrl,
}: Props) => {
  const trpc = useTRPC();
  const [show, setShow] = useState<"lobby" | "call" | "ended">("lobby");
  const [userChoices, setUserChoices] = useState<LocalUserChoices>({
    username: userName,
    audioEnabled: true,
    videoEnabled: false,
    audioDeviceId: "",
    videoDeviceId: "",
  });

  const { mutate: markActive } = useMutation(
    trpc.meetings.markActive.mutationOptions()
  );
  const { mutate: markProcessing } = useMutation(
    trpc.meetings.markProcessing.mutationOptions()
  );

  const handleJoin = (choices: LocalUserChoices) => {
    setUserChoices(choices);
    setShow("call");
  };

  const handleConnected = () => {
    markActive({ id: meetingId });
  };

  const handleDisconnected = () => {
    markProcessing({ id: meetingId });
    setShow("ended");
  };

  if (show === "lobby") {
    return <CallLobby userName={userName} onJoin={handleJoin} />;
  }

  if (show === "ended") {
    return <CallEnded />;
  }

  return (
    <div data-lk-theme="default" className="h-screen">
      <LiveKitRoom
        token={token}
        serverUrl={serverUrl}
        connect={true}
        audio={userChoices.audioEnabled}
        video={userChoices.videoEnabled}
        onConnected={handleConnected}
        onDisconnected={handleDisconnected}
        className="h-full"
      >
        <CallActive meetingName={meetingName} />
      </LiveKitRoom>
    </div>
  );
};
