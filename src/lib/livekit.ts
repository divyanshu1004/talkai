import "server-only";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

export interface LiveKitMeetingMetadata {
  meetingId: string;
  meetingName: string;
  agentId: string;
  agentName: string;
  instructions: string;
}

export function getLiveKitConfig() {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!url || !apiKey || !apiSecret) {
    throw new Error(
      "Missing LiveKit configuration. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in .env."
    );
  }

  const httpUrl = url.replace(/^wss:\/\//i, "https://").replace(/^ws:\/\//i, "http://");
  return { url, httpUrl, apiKey, apiSecret };
}

export function getRoomServiceClient(): RoomServiceClient {
  const { httpUrl, apiKey, apiSecret } = getLiveKitConfig();
  return new RoomServiceClient(httpUrl, apiKey, apiSecret);
}

export async function createLiveKitMeetingRoom(metadata: LiveKitMeetingMetadata) {
  const roomService = getRoomServiceClient();
  try {
    await roomService.createRoom({
      name: metadata.meetingId,
      metadata: JSON.stringify(metadata),
      emptyTimeout: 60,
      maxParticipants: 10,
    });
  } catch (error) {
    // Room may already exist when retrying; update metadata to stay in sync
    console.warn("[livekit] createRoom warning:", error);
    await roomService.updateRoomMetadata(metadata.meetingId, JSON.stringify(metadata));
  }
}

export async function createLiveKitParticipantToken(params: {
  roomName: string;
  identity: string;
  name: string;
  metadata?: string;
}): Promise<{ token: string; serverUrl: string }> {
  const { url, apiKey, apiSecret } = getLiveKitConfig();

  const at = new AccessToken(apiKey, apiSecret, {
    identity: params.identity,
    name: params.name,
    metadata: params.metadata,
    ttl: "1h",
  });

  at.addGrant({
    roomJoin: true,
    room: params.roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();
  return { token, serverUrl: url };
}
