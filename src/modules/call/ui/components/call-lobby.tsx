"use client";

import Link from "next/link";
import { PreJoin, type LocalUserChoices } from "@livekit/components-react";
import { Button } from "@/components/ui/button";

interface Props {
  userName: string;
  onJoin: (choices: LocalUserChoices) => void;
}

export const CallLobby = ({ userName, onJoin }: Props) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-radial from-sidebar-accent to-sidebar p-4">
      <div className="flex flex-col items-center justify-center gap-y-6 bg-background rounded-lg p-6 md:p-8 shadow-sm max-w-lg w-full">
        <div className="flex flex-col gap-y-1 text-center">
          <h6 className="text-lg font-medium">Ready to join?</h6>
          <p className="text-sm text-muted-foreground">
            Set up your camera and microphone before joining the AI meeting.
          </p>
        </div>

        <div className="w-full" data-lk-theme="default">
          <PreJoin
            defaults={{
              username: userName,
              audioEnabled: true,
              videoEnabled: false,
            }}
            joinLabel="Join Call"
            onSubmit={onJoin}
          />
        </div>

        <Button asChild variant="ghost" className="w-full">
          <Link href="/meetings">Cancel</Link>
        </Button>
      </div>
    </div>
  );
};
