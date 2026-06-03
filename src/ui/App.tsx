import React, { useState, useEffect, useRef } from "react";
import { Box, Text, useStdout } from "ink";
import { getCurrentPlayback, CurrentTrackInfo } from "../spotify";
import { getLyrics, LyricsData } from "../lyrics";
import { LyricsDisplay } from "./LyricsDisplay";
import { authEvents } from "../auth";
import Link from "ink-link";
import { is } from "zod/v4/locales";

export const App: React.FC = () => {
  const [track, setTrack] = useState<CurrentTrackInfo | null>(null);
  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const { stdout } = useStdout();
  const [terminalHeight, setTerminalHeight] = useState(stdout.rows || 20);

  const [loginUrl, setLoginUrl] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const lastTrackId = useRef<string | null>(null);

  useEffect(() => {
    const handleUrl = (url: string) => setLoginUrl(url);
    const handleAuth = (success: boolean) => setIsAuthenticated(success);
    authEvents.on("url", handleUrl);
    authEvents.on("success", handleAuth);

    return () => {
      authEvents.off("url", handleUrl);
      authEvents.off("success", handleAuth);
    };
  }, []);

  // Update terminal height on resize
  useEffect(() => {
    const onResize = () => setTerminalHeight(stdout.rows);
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  // Polling Spotify API
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    console.log("starting track pool");
    const poll = async () => {
      const info = await getCurrentPlayback();
      let nextInterval = 2000; // Default 2s

      console.log("track info:", info);

      if (info) {
        setTrack(info);
        setCurrentTime(info.progressMs);

        if (info.id !== lastTrackId.current) {
          lastTrackId.current = info.id;
          const lyricsData = await getLyrics(
            info.id,
            info.artist,
            info.name,
            info.durationMs,
          );
          setLyrics(lyricsData);
        }

        // Transition polling: if < 5s left, poll every 1s
        const remaining = info.durationMs - info.progressMs;
        if (info.isPlaying && remaining < 5000) {
          nextInterval = 1000;
        } else if (!info.isPlaying) {
          nextInterval = 5000; // Slow down if paused
        }
      } else {
        setTrack(null);
        setLyrics(null);
        nextInterval = 10000; // Idle poll every 10s
      }

      timeoutId = setTimeout(poll, nextInterval);
    };

    poll();
    return () => clearTimeout(timeoutId);
  }, []);

  // Local Interpolation for smooth progress
  useEffect(() => {
    if (!track?.isPlaying) return;

    const interval = setInterval(() => {
      setCurrentTime((prev) => prev + 50);
    }, 50);

    return () => clearInterval(interval);
  }, [track?.isPlaying, track?.id]);

  if (!loginUrl && !isAuthenticated) {
    return (
      <Box justifyContent="center" alignItems="center" height={terminalHeight}>
        <Text color="gray">Authentication url being generated...</Text>
      </Box>
    );
  }

  if (loginUrl && !isAuthenticated) {
    return (
      <Box justifyContent="center" alignItems="center" height={terminalHeight}>
        <Link url={loginUrl}>
          <Text color="whiteBright" underline>
            {loginUrl}
          </Text>
        </Link>
      </Box>
    );
  }

  // if (isAuthenticated) {
  //   return (
  //     <Box justifyContent="center" alignItems="center" height={terminalHeight}>
  //       <Text color="gray">Congrats !</Text>
  //     </Box>
  //   );
  // }

  if (!track) {
    return (
      <Box justifyContent="center" alignItems="center" height={terminalHeight}>
        <Text color="gray">Waiting for Spotify playback...</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" height={terminalHeight} padding={1}>
      {/* Header */}
      <Box
        justifyContent="space-between"
        borderStyle="round"
        paddingX={1}
        marginBottom={1}
      >
        <Box flexDirection="column">
          <Text bold color="green">
            {track.name}
          </Text>
          <Text color="gray">{track.artist}</Text>
        </Box>
        <Box alignItems="center">
          <Text color="yellow">
            {Math.floor(currentTime / 60000)}:
            {Math.floor((currentTime % 60000) / 1000)
              .toString()
              .padStart(2, "0")}
            {" / "}
            {Math.floor(track.durationMs / 60000)}:
            {Math.floor((track.durationMs % 60000) / 1000)
              .toString()
              .padStart(2, "0")}
          </Text>
        </Box>
      </Box>

      {/* Lyrics area */}
      <Box flexGrow={1} justifyContent="center">
        {lyrics ? (
          <LyricsDisplay
            lyrics={lyrics.parsedSyncedLyrics}
            currentTime={currentTime}
            height={terminalHeight - 8}
          />
        ) : (
          <Text color="gray">Fetching lyrics...</Text>
        )}
      </Box>

      {/* Progress Bar */}
      <Box marginTop={1}>
        <Text color="green">
          {"█".repeat(
            Math.floor(
              (currentTime / track.durationMs) * (stdout.columns - 10),
            ),
          )}
          {"░".repeat(
            Math.max(
              0,
              stdout.columns -
                10 -
                Math.floor(
                  (currentTime / track.durationMs) * (stdout.columns - 10),
                ),
            ),
          )}
        </Text>
      </Box>
    </Box>
  );
};
