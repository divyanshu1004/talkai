"use client"

import { ErrorState } from "@/components/error-state";
import { useTRPC } from "@/trpc/client";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CallProvider } from "../components/call-provider";

interface Props {
    meetingId: string;
};
export const CallView = ({ meetingId }: Props) => {
    const trpc = useTRPC();
    const {data} = useSuspenseQuery(trpc.meetings.getOne.queryOptions({id: meetingId}));
    
    if (
        data.status === "completed" ||
        data.status === "cancelled" ||
        data.status === "canceled" ||
        data.status === "processing"
    ) {
        const message =
            data.status === "processing"
                ? "This meeting has ended and is currently being processed."
                : "This meeting has already ended.";
        return (
            <div className="flex h-screen items-center justify-center">
                <ErrorState 
                    title="Meeting Unavailable"
                    description={message}
                />
            </div>
        );
    }

    return <CallProvider meetingId={meetingId} meetingName={data.name}/>
};