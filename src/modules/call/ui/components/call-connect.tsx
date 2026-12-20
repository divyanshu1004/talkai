"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LoaderIcon } from "lucide-react";
import { useTRPC } from "@/trpc/client";
import { ErrorState } from "@/components/error-state";
import "@livekit/components-styles";
import { CallUI } from "./call-ui";

interface Props {
  meetingId: string;
  meetingName: string;
  userId: string;
  userName: string;
  userImage: string;
}

export const CallConnect = ({
  meetingId,
  meetingName,
  userName,
}: Props) => {
  const trpc = useTRPC();
  const { mutateAsync: generateToken } = useMutation(
    trpc.meetings.generateToken.mutationOptions()
  );

  const [connection, setConnection] = useState<{
    token: string;
    serverUrl: string;
  }>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;

    generateToken({ meetingId })
      .then((res) => {
        if (!cancelled) {
          setConnection(res);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to connect to meeting."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [meetingId, generateToken]);

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-radial from-sidebar-accent to-sidebar">
        <ErrorState title="Could not connect" description={error} />
      </div>
    );
  }

  if (!connection) {
    return (
      <div className="flex h-screen items-center justify-center bg-radial from-sidebar-accent to-sidebar">
        <LoaderIcon className="size-6 animate-spin text-white" />
      </div>
    );
  }

  return (
    <CallUI
      meetingId={meetingId}
      meetingName={meetingName}
      userName={userName}
      token={connection.token}
      serverUrl={connection.serverUrl}
    />
  );
};
