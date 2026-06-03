import axios from 'axios';
import Conf from 'conf';

export interface SyncedLyric {
  time: number; // in milliseconds
  text: string;
}

export interface LyricsData {
  id: number;
  trackName: string;
  artistName: string;
  duration: number;
  plainLyrics: string;
  syncedLyrics: string;
  parsedSyncedLyrics: SyncedLyric[];
}

const cache = new Conf<Record<string, LyricsData>>({
  projectName: 'spotify-lyrics-cli-cache',
  configName: 'lyrics-cache'
});

export async function getLyrics(
  trackId: string,
  artistName: string,
  trackName: string,
  durationMs: number
): Promise<LyricsData | null> {
  // Check cache first
  const cached = cache.get(trackId);
  if (cached) {
    return cached;
  }

  try {
    const durationSec = Math.round(durationMs / 1000);
    const response = await axios.get('https://lrclib.net/api/get', {
      params: {
        artist_name: artistName,
        track_name: trackName,
        duration: durationSec,
      },
      headers: {
        'User-Agent': 'SpotifyLyricsCLI/1.0.0 (https://github.com/alanjhonatan/spotify-lyrics-cli)'
      }
    });

    console.log('lyrics response:', response.data)
    const data = response.data;
    const lyricsData: LyricsData = {
      id: data.id,
      trackName: data.trackName,
      artistName: data.artistName,
      duration: data.duration,
      plainLyrics: data.plainLyrics || '',
      syncedLyrics: data.syncedLyrics || '',
      parsedSyncedLyrics: parseLRC(data.syncedLyrics || ''),
    };

    // Cache it
    cache.set(trackId, lyricsData);
    return lyricsData;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      // No lyrics found on LRCLIB
      return null;
    }
    throw error;
  }
}

function parseLRC(lrc: string): SyncedLyric[] {
  const lines = lrc.split('\n');
  const result: SyncedLyric[] = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/;

  for (const line of lines) {
    const match = line.match(timeRegex);
    if (match) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const milliseconds = parseInt(match[3].padEnd(3, '0'), 10);
      const time = minutes * 60000 + seconds * 1000 + milliseconds;
      const text = match[4].trim();
      result.push({ time, text });
    }
  }

  return result.sort((a, b) => a.time - b.time);
}
