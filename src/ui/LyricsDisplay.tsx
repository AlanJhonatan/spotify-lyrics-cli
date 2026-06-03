import React from 'react';
import { Box, Text } from 'ink';
import { SyncedLyric } from '../lyrics';

interface Props {
  lyrics: SyncedLyric[];
  currentTime: number;
  height: number;
}

export const LyricsDisplay: React.FC<Props> = ({ lyrics, currentTime, height }) => {
  // Find the index of the active line
  const activeIndex = lyrics.findIndex((line, i) => {
    const nextLine = lyrics[i + 1];
    return currentTime >= line.time && (!nextLine || currentTime < nextLine.time);
  });

  // Calculate which lines to show to keep the active one centered
  const halfHeight = Math.floor(height / 2);
  const start = Math.max(0, activeIndex - halfHeight);
  const end = Math.min(lyrics.length, start + height);
  
  const visibleLyrics = lyrics.slice(start, end);

  return (
    <Box flexDirection="column" alignItems="center" height={height}>
      {visibleLyrics.map((line, i) => {
        const absoluteIndex = start + i;
        const isActive = absoluteIndex === activeIndex;
        
        // Calculate distance from center (0 to 1 range for visible area)
        const distance = Math.abs(absoluteIndex - activeIndex);
        
        // Colors for different distances
        let color = 'white';
        if (!isActive) {
          if (distance === 1) color = '#bbbbbb';
          else if (distance === 2) color = '#888888';
          else if (distance === 3) color = '#555555';
          else color = '#333333';
        }

        return (
          <Box key={`${line.time}-${absoluteIndex}`} marginY={isActive ? 1 : 0}>
            <Text
              bold={isActive}
              color={color}
              wrap="truncate-end"
            >
              {line.text || '...'}
            </Text>
          </Box>
        );
      })}
      {lyrics.length === 0 && (
        <Text color="yellow">No lyrics found for this track.</Text>
      )}
    </Box>
  );
};
