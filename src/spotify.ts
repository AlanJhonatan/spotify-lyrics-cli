import { SpotifyApi, PlaybackState, Track } from "@spotify/web-api-ts-sdk";
import { getAuthenticatedSdk } from "./auth";

export interface CurrentTrackInfo {
  id: string;
  name: string;
  artist: string;
  durationMs: number;
  progressMs: number;
  isPlaying: boolean;
  albumArt?: string;
}

export async function getCurrentPlayback(): Promise<CurrentTrackInfo | null> {
  const sdk = await getAuthenticatedSdk();

  try {
    const playback = await sdk.player.getCurrentlyPlayingTrack();

    if (
      !playback ||
      !playback.item ||
      playback.currently_playing_type !== "track"
    ) {
      return null;
    }

    const track = playback.item as Track;

    return {
      id: track.id,
      name: track.name,
      artist: track.artists.map((a) => a.name).join(", "),
      durationMs: track.duration_ms,
      progressMs: playback.progress_ms,
      isPlaying: playback.is_playing,
      albumArt: track.album.images[0]?.url,
    };
  } catch (error) {
    console.error("Error fetching playback:", error);
    return null;
  }
}
