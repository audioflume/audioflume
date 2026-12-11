"use client";

import type { Song } from "@/lib/types";
import { useEffect, useMemo, useRef } from "react";
import { usePlayer } from "@/context/PlayerContext";
import { useUserPreferences } from "@/context/UserPreferencesContext";
import {
  parseEditPoints,
  SongCardCuePointOverlay,
  SongCardWaveform,
  type SharedWaveformCanvasHandle,
} from "@filmwave/shared";

const SONG_CARD_WAVEFORM_OPTIONS = { barWidth: 1.25, barGap: 1.25 };

function parseWaveformPeaks(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Waveform({
  song,
  playbackQueue,
  compact = false,
  highlightedEditPointTypes = [],
  showEditPointMarkers,
}: {
  song: Song;
  playbackQueue?: Song[];
  compact?: boolean;
  highlightedEditPointTypes?: string[];
  showEditPointMarkers?: boolean;
}) {
  const waveformRef = useRef<SharedWaveformCanvasHandle | null>(null);
  const progressRef = useRef(0);

  const { showEditPointMarkers: globalShowEditPointMarkers } = useUserPreferences();
  const shouldShowEditPointMarkers =
    showEditPointMarkers ?? globalShowEditPointMarkers;

  const {
    registerWaveform,
    unregisterWaveform,
    seekTo: contextSeekTo,
    setQueue,
    isPlaying,
    currentSong,
  } = usePlayer();

  const isPlayingRef = useRef(isPlaying);
  const currentSongIdRef = useRef<string | null>(currentSong?.id ?? null);

  const peaks = useMemo(
    () => parseWaveformPeaks(song.waveformPeaks),
    [song.waveformPeaks],
  );

  const editPoints = useMemo(
    () => parseEditPoints(song.editPoints),
    [song.editPoints],
  );

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    currentSongIdRef.current = currentSong?.id ?? null;
  }, [isPlaying, currentSong?.id]);

  useEffect(() => {
    const handle = {
      seekTo: (progress: number) => {
        progressRef.current = progress;
        waveformRef.current?.seekTo(progress);
      },
    };
    registerWaveform(song.id, handle);

    return () => unregisterWaveform(song.id, handle);
  }, [song.id, song.waveformPeaks, registerWaveform, unregisterWaveform]);

  const seekToProgress = (progress: number) => {
    const shouldPlay = isPlayingRef.current;

    progressRef.current = progress;
    waveformRef.current?.seekTo(progress);
    if (playbackQueue) setQueue(playbackQueue);
    contextSeekTo(song, progress, shouldPlay);
  };

  const markerOverlay = shouldShowEditPointMarkers ? (
    <SongCardCuePointOverlay
      editPoints={editPoints}
      duration={song.duration}
      highlightedEditPointTypes={highlightedEditPointTypes}
      compact={compact}
      onSeek={seekToProgress}
    />
  ) : null;

  return (
    <SongCardWaveform
      ref={waveformRef}
      peaks={peaks}
      options={SONG_CARD_WAVEFORM_OPTIONS}
      progress={progressRef.current}
      overlay={markerOverlay}
      compact={compact}
      ariaLabel={`Seek ${song.title}`}
      onSeek={seekToProgress}
      audioPreloadSource={song.playbackUrl || undefined}
    />
  );
}
