"use client";
import { useState } from "react";
import { useTRPC } from "@/trpc/client";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/hooks/use-confirm";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { MeetingIdViewHeader } from "../components/meeting-id-view-header";
import { UpdateMeetingDialog } from "../components/update-meeting-dialog";
import { UpcomingState } from "../components/upcoming-state";
import { ActiveState } from "../components/active-state";
import { CancelledState } from "../components/cancelled-state";
import { ProcessingState } from "../components/processing-state";
import { CompletedState } from "../components/completed-state";





interface Props {
    meetingId: string;
};
export const MeetingIdView = ({ meetingId }: Props) => {
    const trpc = useTRPC();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [updateMeetingDialogOpen, setUpdateMeetingDialogOpen] = useState(false);
    const [RemoveConfirmation, confirmRemove] = useConfirm(
        "Are you sure you want to remove this meeting?",
        "The following action will remove this meeting"
    );

    const { data } = useSuspenseQuery({
        ...trpc.meetings.getOne.queryOptions({ id: meetingId }),
        refetchInterval: (query) =>
            query.state.data?.status === "processing" ? 3000 : false,
    });

    const removeMeeting = useMutation(
        trpc.meetings.remove.mutationOptions({
            onSuccess: async()=>{
                await queryClient.invalidateQueries(trpc.meetings.getMany.queryOptions({}));
                await queryClient.invalidateQueries(
                    trpc.premium.getFreeUsage.queryOptions(),
                );
                router.push("/meetings");
            },
        }),
    );

    const handleRemoveMeeting = async () => {
        const ok = await confirmRemove();
        if(!ok){
            return;
        }
        await removeMeeting.mutateAsync({id: meetingId});
    };

    const isActive = data.status === "active";
    const isUpcoming = data.status === "upcoming";
    const isCancelled = data.status === "cancelled" || data.status === "canceled";
    const isCompleted = data.status === "completed";
    const isProcessing = data.status === "processing";

    return (
        <>
        <RemoveConfirmation />
        <UpdateMeetingDialog 
            open={updateMeetingDialogOpen}
            onOpenChange={setUpdateMeetingDialogOpen}
            initialValues={data}
        
        />
        <div className="flex-1 px-4 py-4 md:px-8 flex flex-col gap-y-4">
            <MeetingIdViewHeader
                meetingId={meetingId}
                meetingName={data?.name}
                onEdit={() => setUpdateMeetingDialogOpen(true)}
                onRemove={handleRemoveMeeting}
            />
            {isCancelled && <CancelledState />}
            {isCompleted && <CompletedState data={data} />}
            {isProcessing && <ProcessingState />}
            {isActive && <ActiveState meetingId={meetingId}/>}
            {isUpcoming && (
                <UpcomingState
                meetingId={meetingId}

            />
            )}
        </div>
        </>
    );
};

export const MeetingIdViewLoading = () => {
    return (
        <LoadingState
            title="Loading Meeting"
            description="Please wait while we load the meeting details."
        />
    );
};
export const MeetingIdViewError = () => {
    return (
        <ErrorState
            title="Failed to load Meeting"
            description="An error occurred while loading the meeting. Please try again later."
        />  
    );
};