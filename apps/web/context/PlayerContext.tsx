"use client";

import type { Song } from "@/lib/types";
import Hls from "hls.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  ReactNode,
} from "react";

type WaveformHandle = {
  seekTo: (progress: number) => void;
};

type PlayerBroadcastMessage =
  | {
      type: "playing";
      tabId: string;
      song: Song;
      currentTime: number;
      duration: number;
      sentAt: number;
    }
  | {
      type: "paused";
      tabId: string;
      songId: string | null;
      currentTime: number;
      duration: number;
    }
  | {
      type: "closed";
      tabId: string;
    }
  | {
      type: "pause-request";
      tabId: string;
      targetTabId: string;
    };

type PlayerProgressSnapshot = {
  currentTime: number;
  duration: number;
};

type PlayerProgressStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PlayerProgressSnapshot;
};

type PlaybackStore = {
  subscribe: (listener: () => void) => () => void;
  getSongId: () => string | null;
  getIsPlaying: () => boolean;
};

type PlayerContextType = {
  currentSong: Song | null;
  isPlaying: boolean;
  remotePlayingInAnotherTab: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  setVolume: (volume: number, previewOnly?: boolean) => void;
  togglePlayPause: (song: Song) => void;
  seekTo: (song: Song, progress: number, shouldPlay: boolean) => void;
  registerWaveform: (songId: string, handle: WaveformHandle) => void;
  unregisterWaveform: (songId: string, handle: WaveformHandle) => void;
  setQueue: (songs: Song[]) => void;
  navigateTrack: (direction: "prev" | "next") => void;
  repeatSongId: string | null;
  toggleRepeatSong: (songId: string) => void;
  closePlayer: () => void;
};

const PlayerContext = createContext<PlayerContextType | null>(null);
const PlayerProgressContext = createContext<PlayerProgressStore | null>(null);
const PlaybackStoreContext = createContext<PlaybackStore | null>(null);

const PLAYER_STORAGE_KEY = "filmwave-player-state";
const VOLUME_STORAGE_KEY = "filmwave-player-volume";
const WEBSITE_VOLUME_SCALE = 1;
// Local trial only, until the media CDN's CORS responses and playback are verified.
const SMOOTH_VOLUME_ENABLED = process.env.NEXT_PUBLIC_AUDIOFLUME_SMOOTH_VOLUME === "1";
// Temporary playback diagnostic; speculative preloading remains enabled by default.
const SPECULATIVE_PRELOAD_ENABLED = process.env.NEXT_PUBLIC_AUDIOFLUME_PRELOAD !== "0";
const SMOOTH_VOLUME_TIME_CONSTANT = 0.01;
const SMOOTH_VOLUME_SETTLE_TIME = 0.12;
// Opt-in trial for browser playback/seek clicks; requires the smooth-volume graph.
const PLAYBACK_ENVELOPE_ENABLED = SMOOTH_VOLUME_ENABLED && process.env.NEXT_PUBLIC_AUDIOFLUME_PLAYBACK_ENVELOPE === "1";
const PLAYBACK_ENVELOPE_SECONDS = 0.01;
const CLOSE_PLAYER_EVENT = "filmwave:close-player";
const PLAYER_BROADCAST_CHANNEL = "filmwave-player";
const STORAGE_WRITE_INTERVAL_MS = 5000;
const TRACK_SCROLL_EDGE_PADDING = 12;
const HOVER_PRELOAD_DELAY_MS = 150;
const HOVER_PRELOAD_GRACE_MS = 1000;
const PRELOAD_WARMUP_MS = 2000;
const PRELOAD_BUFFER_SECONDS = 3;

type SmoothVolumeGraph = {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  transition?: { gain: GainNode; pending: boolean };
};

function holdPlaybackEnvelope(graph: SmoothVolumeGraph | null, audio: HTMLAudioElement) {
  if (graph?.audio !== audio || !graph.transition) return;
  const transition = graph.transition;
  const now = transition.gain.context.currentTime;
  transition.gain.gain.cancelScheduledValues(now);
  transition.gain.gain.setValueAtTime(0, now);
  transition.pending = true;
}

function releasePlaybackEnvelope(graph: SmoothVolumeGraph | null, audio: HTMLAudioElement) {
  if (graph?.audio !== audio || !graph.transition?.pending ||
      audio.paused || audio.seeking || audio.readyState < 3 || audio.error ||
      graph.transition.gain.context.state !== "running") return;
  const transition = graph.transition;
  const now = transition.gain.context.currentTime;
  const param = transition.gain.gain;
  param.cancelScheduledValues(now);
  param.setValueAtTime(0, now);
  param.linearRampToValueAtTime(1, now + PLAYBACK_ENVELOPE_SECONDS);
  transition.pending = false;
}

function supportsSmoothVolumeSource(source: string) {
  if (!SMOOTH_VOLUME_ENABLED || typeof AudioContext === "undefined") return false;
  try {
    const url = new URL(source);
    return url.origin === "https://music-library.audioflume.com" && /\.mp3$/i.test(url.pathname);
  } catch {
    return false;
  }
}

type PreparedAudio = {
  audio: HTMLAudioElement;
  stopWarmup: () => void;
  warmed: boolean;
  warming: boolean;
};

function getPreloadSource(song: Song | null | undefined) {
  const source = song?.playbackUrl;
  return source && /\.mp3(?:[?#]|$)/i.test(source) ? source : "";
}

function canSpeculativelyPreload() {
  if (!SPECULATIVE_PRELOAD_ENABLED) return false;
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  return document.visibilityState === "visible" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !connection?.saveData && connection?.effectiveType !== "slow-2g" &&
    connection?.effectiveType !== "2g";
}

function bufferedAhead(audio: HTMLAudioElement) {
  for (let i = 0; i < audio.buffered.length; i++) {
    if (audio.buffered.start(i) <= audio.currentTime && audio.currentTime <= audio.buffered.end(i)) {
      return audio.buffered.end(i) - audio.currentTime;
    }
  }
  return 0;
}

function releasePreparedAudio(entry: PreparedAudio) {
  entry.stopWarmup();
  entry.audio.removeAttribute("src");
  entry.audio.load();
}

function createTabId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isInterruptedPlayError(err: unknown) {
  if (!(err instanceof DOMException)) return false;
  return (
    err.name === "AbortError" ||
    err.message.includes("interrupted by a call to pause") ||
    err.message.includes("interrupted by a new load request")
  );
}

function isValidStoredSong(value: unknown): value is Song {
  if (!value || typeof value !== "object") return false;
  const song = value as Partial<Song>;
  return (
    typeof song.id === "string" &&
    typeof song.title === "string" &&
    typeof song.artist === "string" &&
    typeof song.audioUrl === "string" &&
    Array.isArray(song.stems) &&
    typeof song.waveformPeaks === "string"
  );
}

function isPlayerBroadcastMessage(
  value: unknown,
): value is PlayerBroadcastMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<PlayerBroadcastMessage>;
  if (typeof message.tabId !== "string") return false;
  if (message.type === "closed") return true;
  if (message.type === "pause-request") {
    return typeof message.targetTabId === "string";
  }
  if (message.type === "paused") {
    return (
      (typeof message.songId === "string" || message.songId === null) &&
      typeof message.currentTime === "number" &&
      typeof message.duration === "number"
    );
  }
  if (message.type === "playing") {
    return (
      isValidStoredSong(message.song) &&
      typeof message.currentTime === "number" &&
      typeof message.duration === "number" &&
      typeof message.sentAt === "number"
    );
  }
  return false;
}

function getSongSource(song: Song) {
  return song.playbackUrl || song.hlsUrl || song.audioUrl;
}

function canPlayNativeHls(audio: HTMLAudioElement) {
  return Boolean(audio.canPlayType("application/vnd.apple.mpegurl"));
}

function scrollSongCardIntoView(songId: string) {
  window.requestAnimationFrame(() => {
    const selector = `[data-song-card-id="${CSS.escape(songId)}"]`;
    const card = document.querySelector<HTMLElement>(selector);
    if (!card) return;

    const rect = card.getBoundingClientRect();
    const searchFilter = document.querySelector<HTMLElement>(".filmwave-search-filter-sticky");
    const player = document.querySelector<HTMLElement>(".filmwave-music-player");
    const searchFilterRect = searchFilter?.getBoundingClientRect();
    const playerRect = player?.getBoundingClientRect();
    const visibleTop = (searchFilterRect?.bottom ?? 0) + TRACK_SCROLL_EDGE_PADDING;
    const visibleBottom = (playerRect?.top ?? window.innerHeight) - TRACK_SCROLL_EDGE_PADDING;

    if (rect.top >= visibleTop && rect.bottom <= visibleBottom) return;

    const scrollDelta = rect.top < visibleTop
      ? rect.top - visibleTop
      : rect.bottom - visibleBottom;

    window.scrollBy({ top: scrollDelta, behavior: "smooth" });
  });
}

function writeStoredPlayerState({
  currentSong,
  currentTime,
  duration,
}: {
  currentSong: Song;
  currentTime: number;
  duration: number;
}) {
  try {
    window.localStorage.setItem(
      PLAYER_STORAGE_KEY,
      JSON.stringify({ currentSong, currentTime, duration }),
    );
  } catch {
    // Ignore storage failures
  }
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioListenersRef = useRef<AbortController | null>(null);
  const preparedAudioRef = useRef<Map<string, PreparedAudio>>(new Map());
  const hoverSourceRef = useRef("");
  const pendingHoverSourceRef = useRef("");
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const activeSourceRef = useRef("");
  const pendingPlayAfterManifestRef = useRef(false);

  const waveformsRef = useRef<Map<string, Set<WaveformHandle>>>(new Map());
  const currentSongRef = useRef<Song | null>(null);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const isPlayingRef = useRef(false);
  const volumeRef = useRef(1);
  const gainContextRef = useRef<AudioContext | null>(null);
  const gainGraphRef = useRef<SmoothVolumeGraph | null>(null);
  const gainResumeRef = useRef<Promise<void> | null>(null);

  const progressSnapshotRef = useRef<PlayerProgressSnapshot>({
    currentTime: 0,
    duration: 0,
  });
  const progressSubscribersRef = useRef<Set<() => void>>(new Set());
  const playbackSubscribersRef = useRef<Set<() => void>>(new Set());

  const queueRef = useRef<Song[]>([]);
  const repeatSongIdRef = useRef<string | null>(null);
  const playRequestIdRef = useRef(0);
  const pendingSeekRequestIdRef = useRef(0);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const tabIdRef = useRef(createTabId());
  const remoteOwnerTabIdRef = useRef<string | null>(null);
  const takingPlaybackOwnershipRef = useRef(false);
  const lastBroadcastTimeRef = useRef(0);
  const lastStorageWriteTimeRef = useRef(0);

  const playSongDirectlyRef = useRef<(song: Song, shouldPlay?: boolean) => void>(() => {});
  const navigateTrackRef = useRef<(direction: "prev" | "next", forcePlay?: boolean) => void>(() => {});

  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [remotePlayingInAnotherTab, setRemotePlayingInAnotherTab] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const [repeatSongId, setRepeatSongId] = useState<string | null>(null);

  const toggleRepeatSong = useCallback((songId: string) => {
    const nextId = repeatSongIdRef.current === songId ? null : songId;
    repeatSongIdRef.current = nextId;
    setRepeatSongId(nextId);
  }, []);

  const emitPlaybackUpdate = useCallback(() => {
    playbackSubscribersRef.current.forEach((l) => l());
  }, []);

  const setIsPlayingState = useCallback(
    (value: boolean) => {
      isPlayingRef.current = value;
      setIsPlaying(value);
      emitPlaybackUpdate();
    },
    [emitPlaybackUpdate],
  );

  const subscribeToPlayback = useCallback((listener: () => void) => {
    playbackSubscribersRef.current.add(listener);
    return () => { playbackSubscribersRef.current.delete(listener); };
  }, []);

  const getPlaybackSongId = useCallback(() => currentSongRef.current?.id ?? null, []);
  const getPlaybackIsPlaying = useCallback(
    () => isPlayingRef.current || remoteOwnerTabIdRef.current !== null,
    [],
  );

  const playbackStore = useMemo<PlaybackStore>(
    () => ({
      subscribe: subscribeToPlayback,
      getSongId: getPlaybackSongId,
      getIsPlaying: getPlaybackIsPlaying,
    }),
    [subscribeToPlayback, getPlaybackSongId, getPlaybackIsPlaying],
  );

  const emitProgressUpdate = useCallback(() => {
    progressSnapshotRef.current = {
      currentTime: currentTimeRef.current,
      duration: durationRef.current,
    };
    progressSubscribersRef.current.forEach((l) => l());
  }, []);

  const subscribeToProgress = useCallback((listener: () => void) => {
    progressSubscribersRef.current.add(listener);
    return () => { progressSubscribersRef.current.delete(listener); };
  }, []);

  const getProgressSnapshot = useCallback(() => progressSnapshotRef.current, []);

  const progressStore = useMemo<PlayerProgressStore>(
    () => ({
      subscribe: subscribeToProgress,
      getSnapshot: getProgressSnapshot,
    }),
    [subscribeToProgress, getProgressSnapshot],
  );

  const postPlayerMessage = useCallback((message: PlayerBroadcastMessage) => {
    channelRef.current?.postMessage(message);
  }, []);

  const postPlayingState = useCallback(() => {
    const current = currentSongRef.current;
    if (!current) return;
    postPlayerMessage({
      type: "playing",
      tabId: tabIdRef.current,
      song: current,
      currentTime: currentTimeRef.current,
      duration: durationRef.current || current.duration || 0,
      sentAt: Date.now(),
    });
  }, [postPlayerMessage]);

  const postPausedState = useCallback(() => {
    postPlayerMessage({
      type: "paused",
      tabId: tabIdRef.current,
      songId: currentSongRef.current?.id || null,
      currentTime: currentTimeRef.current,
      duration: durationRef.current,
    });
  }, [postPlayerMessage]);

  const setCurrentTimeState = useCallback(
    (value: number) => {
      currentTimeRef.current = value;
      emitProgressUpdate();
    },
    [emitProgressUpdate],
  );

  const setDurationState = useCallback(
    (value: number) => {
      durationRef.current = value;
      emitProgressUpdate();
    },
    [emitProgressUpdate],
  );

  const disconnectGainGraph = useCallback(() => {
    const graph = gainGraphRef.current;
    if (!graph) return;
    graph.source.disconnect();
    graph.gain.disconnect();
    graph.transition?.gain.disconnect();
    gainGraphRef.current = null;
  }, []);

  const connectGainGraph = useCallback((audio: HTMLAudioElement) => {
    if (!supportsSmoothVolumeSource(activeSourceRef.current) ||
        audioRef.current !== audio || audio.crossOrigin !== "anonymous" ||
        audio.currentSrc !== activeSourceRef.current || audio.readyState < 1 || audio.error) return;
    if (gainGraphRef.current?.audio === audio) return;
    const context = gainContextRef.current;
    if (!context || context.state !== "running") return;

    // Connect only a successfully loaded CORS media element, never a speculative one.
    // Preserve the existing effective gain during the one-time native-to-Web-Audio handoff.
    const gain = context.createGain();
    gain.gain.value = audio.volume;
    const transition = PLAYBACK_ENVELOPE_ENABLED
      ? { gain: context.createGain(), pending: true }
      : undefined;
    if (transition) {
      transition.gain.gain.value = 0;
      gain.connect(transition.gain);
      transition.gain.connect(context.destination);
    } else {
      gain.connect(context.destination);
    }
    try {
      const source = context.createMediaElementSource(audio);
      source.connect(gain);
      gainGraphRef.current = { audio, source, gain, transition };
      audio.volume = 1;
      releasePlaybackEnvelope(gainGraphRef.current, audio);
    } catch (error) {
      gain.disconnect();
      transition?.gain.disconnect();
      console.warn("[Player] Could not initialize smooth volume:", error);
    }
  }, []);

  const prepareGainContext = useCallback((audio: HTMLAudioElement) => {
    if (!supportsSmoothVolumeSource(activeSourceRef.current) ||
        audioRef.current !== audio || audio.crossOrigin !== "anonymous") return;
    // In the envelope trial, resume the context during the playback gesture.
    // Graph attachment still waits for successfully loaded CORS metadata.
    if (!PLAYBACK_ENVELOPE_ENABLED &&
        (audio.currentSrc !== activeSourceRef.current || audio.readyState < 1 || audio.error)) return;
    try {
      const context = gainContextRef.current ?? new AudioContext();
      gainContextRef.current = context;
      if (context.state === "running") {
        connectGainGraph(audio);
      } else if (context.state !== "closed" && !gainResumeRef.current) {
        // Never delay play() or network loading while the audio context starts.
        gainResumeRef.current = context.resume().then(() => {
          const current = audioRef.current;
          if (gainContextRef.current === context && current) connectGainGraph(current);
        }).catch(error => {
          console.warn("[Player] Could not resume smooth volume:", error);
        }).finally(() => { gainResumeRef.current = null; });
      }
    } catch (error) {
      console.warn("[Player] Smooth volume is unavailable:", error);
    }
  }, [connectGainGraph]);

  const applyAudioVolume = useCallback((value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = value * WEBSITE_VOLUME_SCALE;
    let graph = gainGraphRef.current;
    if (!graph && SMOOTH_VOLUME_ENABLED) {
      prepareGainContext(audio);
      graph = gainGraphRef.current;
    }
    if (graph?.audio === audio) {
      const context = graph.gain.context;
      const now = context.currentTime;
      const param = graph.gain.gain;
      // Schedule gain on the audio rendering timeline instead of writing native volume steps.
      param.cancelScheduledValues(now);
      param.setTargetAtTime(target, now, SMOOTH_VOLUME_TIME_CONSTANT);
      param.setValueAtTime(target, now + SMOOTH_VOLUME_SETTLE_TIME);
      if (context.state !== "running") prepareGainContext(audio);
    } else if (audio.volume !== target) {
      audio.volume = target;
    }
  }, [prepareGainContext]);

  const setVolume = useCallback((value: number, previewOnly = false) => {
    const nextVolume = Number.isFinite(value)
      ? Math.max(0, Math.min(1, value))
      : 1;
    volumeRef.current = nextVolume;
    applyAudioVolume(nextVolume);
    if (previewOnly) return;
    setVolumeState(nextVolume);
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(nextVolume));
    } catch {
      // Ignore storage failures
    }
  }, [applyAudioVolume]);

  const destroyHls = useCallback(() => {
    pendingPlayAfterManifestRef.current = false;
    hlsRef.current?.destroy();
    hlsRef.current = null;
  }, []);

  const clearPreparedAudio = useCallback(() => {
    for (const entry of preparedAudioRef.current.values()) releasePreparedAudio(entry);
    preparedAudioRef.current.clear();
  }, []);

  const clearHoverPreload = useCallback(() => {
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = null;
    pendingHoverSourceRef.current = "";
    hoverSourceRef.current = "";
  }, []);

  const refreshPreloads = useCallback(() => {
    const pool = preparedAudioRef.current;
    if (!canSpeculativelyPreload()) {
      clearPreparedAudio();
      return;
    }
    const active = audioRef.current;
    const playingLocally = !!active && !active.paused && !remoteOwnerTabIdRef.current;
    const desired = new Set<string>();
    const hoverSource = hoverSourceRef.current;
    if (hoverSource && hoverSource !== activeSourceRef.current) desired.add(hoverSource);
    if (playingLocally) {
      const queue = queueRef.current;
      const index = queue.findIndex(song => song.id === currentSongRef.current?.id);
      if (index >= 0) {
        for (const song of [queue[index + 1], queue[index - 1]]) {
          const source = getPreloadSource(song);
          if (source && source !== activeSourceRef.current) desired.add(source);
        }
      }
    }
    for (const [source, entry] of pool) {
      if (!desired.has(source)) {
        releasePreparedAudio(entry);
        pool.delete(source);
      }
    }
    // Never initiate speculative requests while the active track needs its buffer.
    if (playingLocally && active && bufferedAhead(active) < PRELOAD_BUFFER_SECONDS) return;
    // A newly hovered track takes priority over an ongoing queue warmup.
    if (hoverSource && desired.has(hoverSource) && !pool.get(hoverSource)?.warmed) {
      for (const [source, entry] of pool) {
        if (source !== hoverSource && entry.warming) entry.stopWarmup();
      }
    }
    for (const source of desired) {
      let entry = pool.get(source);
      if (!entry) {
        const audio = new Audio();
        audio.muted = true;
        if (supportsSmoothVolumeSource(source)) audio.crossOrigin = "anonymous";
        audio.preload = "metadata";
        entry = { audio, stopWarmup: () => {}, warmed: false, warming: false };
        pool.set(source, entry);
        audio.src = source;
        audio.load();
      }
      if (!entry.warmed && !entry.audio.error && !Array.from(pool.values()).some(item => item.warming)) {
        const prepared = entry;
        const audio = prepared.audio;
        prepared.warmed = true;
        prepared.warming = true;
        const stop = () => {
          clearTimeout(timeout);
          audio.removeEventListener("progress", onProgress);
          audio.preload = "metadata";
          prepared.warming = false;
        };
        const onProgress = () => {
          if (bufferedAhead(audio) >= PRELOAD_BUFFER_SECONDS) stop();
        };
        const timeout = setTimeout(stop, PRELOAD_WARMUP_MS);
        prepared.stopWarmup = stop;
        audio.addEventListener("progress", onProgress);
        audio.preload = "auto";
        onProgress();
      }
    }
  }, [clearPreparedAudio]);

  const beginSongPreload = useCallback((source: string) => {
    if (!source || source === activeSourceRef.current || !canSpeculativelyPreload()) return;
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = null;
    pendingHoverSourceRef.current = source;
    if (hoverSourceRef.current === source) return;
    hoverSourceRef.current = "";
    refreshPreloads();
    hoverTimerRef.current = setTimeout(() => {
      hoverTimerRef.current = null;
      if (pendingHoverSourceRef.current !== source) return;
      hoverSourceRef.current = source;
      refreshPreloads();
    }, HOVER_PRELOAD_DELAY_MS);
  }, [refreshPreloads]);

  const endSongPreload = useCallback((source: string) => {
    if (!source || pendingHoverSourceRef.current !== source) return;
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current);
    pendingHoverSourceRef.current = "";
    hoverTimerRef.current = null;
    if (hoverSourceRef.current !== source) return;
    // Briefly retain the warm track while moving from waveform to its play button.
    hoverTimerRef.current = setTimeout(() => {
      hoverTimerRef.current = null;
      if (hoverSourceRef.current === source) hoverSourceRef.current = "";
      refreshPreloads();
    }, HOVER_PRELOAD_GRACE_MS);
  }, [refreshPreloads]);

  const takePreparedAudio = useCallback((source: string) => {
    const entry = preparedAudioRef.current.get(source);
    if (!entry) return null;
    preparedAudioRef.current.delete(source);
    if (entry.audio.error) {
      releasePreparedAudio(entry);
      return null;
    }
    entry.stopWarmup();
    return entry.audio;
  }, []);

  const loadSongSource = useCallback(
    (audio: HTMLAudioElement, song: Song, playAfterLoad = false, startTime?: number) => {
      const nextSource = getSongSource(song);
      if (!nextSource) return audio;

      if (activeSourceRef.current === nextSource) {
        if (playAfterLoad && audio.paused) {
          if (PLAYBACK_ENVELOPE_ENABLED) holdPlaybackEnvelope(gainGraphRef.current, audio);
          if (SMOOTH_VOLUME_ENABLED) prepareGainContext(audio);
          audio.play().catch((err) => {
            if (!isInterruptedPlayError(err)) console.warn("[Player] play() rejected:", err);
          });
        }
        return audio;
      }

      if (PLAYBACK_ENVELOPE_ENABLED) holdPlaybackEnvelope(gainGraphRef.current, audio);
      activeSourceRef.current = nextSource;
      destroyHls();
      const prepared = takePreparedAudio(nextSource);
      clearHoverPreload();
      clearPreparedAudio();
      if (prepared) {
        const previousAudio = audio;
        audio = getAudio(prepared);
        previousAudio.pause();
        previousAudio.removeAttribute("src");
        previousAudio.load();
        if (audio.readyState >= 1 && Number.isFinite(audio.duration)) setDurationState(audio.duration);
        if (playAfterLoad) {
          if (PLAYBACK_ENVELOPE_ENABLED) prepareGainContext(audio);
          audio.play().catch((err) => {
            if (!isInterruptedPlayError(err)) console.warn("[Player] play() rejected:", err);
          });
        }
        return audio;
      }

      if (SMOOTH_VOLUME_ENABLED) {
        const useGain = supportsSmoothVolumeSource(nextSource);
        // A media element associated with Web Audio cannot return to native output.
        // Use a fresh native element only when switching away from eligible MP3s.
        if (!useGain && gainGraphRef.current?.audio === audio) {
          const previousAudio = audio;
          audio = getAudio(new Audio());
          previousAudio.pause();
          previousAudio.removeAttribute("src");
          previousAudio.load();
        }
        if (useGain) audio.crossOrigin = "anonymous";
        else audio.removeAttribute("crossorigin");
      }

      if (song.hlsUrl && nextSource === song.hlsUrl) {
        if (canPlayNativeHls(audio)) {
          audio.src = song.hlsUrl;
          if (playAfterLoad) {
            audio.play().catch((err) => {
              if (!isInterruptedPlayError(err)) console.warn("[Player] play() rejected:", err);
            });
          }
          return audio;
        }

        if (Hls.isSupported()) {
          const hls = new Hls({
            lowLatencyMode: false,
            backBufferLength: 30,
            maxBufferLength: 30,
            startFragPrefetch: true,
            startPosition: startTime ?? -1,
          });

          hls.loadSource(song.hlsUrl);
          hls.attachMedia(audio);
          hlsRef.current = hls;

          if (playAfterLoad) {
            pendingPlayAfterManifestRef.current = true;

            hls.once(Hls.Events.MANIFEST_PARSED, () => {
              if (!pendingPlayAfterManifestRef.current) return;
              pendingPlayAfterManifestRef.current = false;

              audio.play().catch((err) => {
                if (!isInterruptedPlayError(err)) {
                  console.warn("[Player] play() rejected after manifest:", err);
                }
              });
            });
          }

          return audio;
        }
      }

      audio.src = song.playbackUrl || song.audioUrl;
      activeSourceRef.current = audio.src;

      if (playAfterLoad) {
        if (PLAYBACK_ENVELOPE_ENABLED) prepareGainContext(audio);
        audio.play().catch((err) => {
          if (!isInterruptedPlayError(err)) console.warn("[Player] play() rejected:", err);
        });
      }
      return audio;
    },
    [destroyHls, takePreparedAudio, clearHoverPreload, clearPreparedAudio, setDurationState, prepareGainContext],
  );

  const clearAudioSource = useCallback((audio: HTMLAudioElement) => {
    destroyHls();
    activeSourceRef.current = "";
    audio.removeAttribute("src");
    audio.load();
  }, [destroyHls]);

  function getAudio(prepared?: HTMLAudioElement): HTMLAudioElement {
    if (prepared || !audioRef.current) {
      if (SMOOTH_VOLUME_ENABLED) disconnectGainGraph();
      audioListenersRef.current?.abort();
      const listeners = new AbortController();
      audioListenersRef.current = listeners;
      const audio = prepared ?? new Audio();
      audioRef.current = audio;
      audio.preload = "auto";
      audio.volume = volumeRef.current * WEBSITE_VOLUME_SCALE;
      if (prepared) audio.muted = false;
      if (SMOOTH_VOLUME_ENABLED) connectGainGraph(audio);

      audio.addEventListener("play", () => {
        takingPlaybackOwnershipRef.current = false;
        remoteOwnerTabIdRef.current = null;
        setRemotePlayingInAnotherTab(false);
        setIsPlayingState(true);
        postPlayingState();
      }, { signal: listeners.signal });

      audio.addEventListener("playing", refreshPreloads, { signal: listeners.signal });
      if (SMOOTH_VOLUME_ENABLED) {
        audio.addEventListener("playing", () => prepareGainContext(audio), { signal: listeners.signal });
      }
      if (PLAYBACK_ENVELOPE_ENABLED) {
        const releaseEnvelope = () => releasePlaybackEnvelope(gainGraphRef.current, audio);
        audio.addEventListener("playing", releaseEnvelope, { signal: listeners.signal });
        audio.addEventListener("seeked", releaseEnvelope, { signal: listeners.signal });
        audio.addEventListener("canplay", releaseEnvelope, { signal: listeners.signal });
        audio.addEventListener("seeking", () => {
          if (audio.seeking) holdPlaybackEnvelope(gainGraphRef.current, audio);
        }, { signal: listeners.signal });
        audio.addEventListener("pause", () => {
          if (audio.paused) holdPlaybackEnvelope(gainGraphRef.current, audio);
        }, { signal: listeners.signal });
      }
      audio.addEventListener("waiting", clearPreparedAudio, { signal: listeners.signal });

      audio.addEventListener("pause", () => {
        setIsPlayingState(false);
        refreshPreloads();
      }, { signal: listeners.signal });

      audio.addEventListener("stalled", () => {
        const stalledTime = audio.currentTime;
        if (audio.paused) return;
        window.setTimeout(() => {
          if (audioRef.current !== audio || audio.paused || audio.currentTime !== stalledTime) return;
          try {
            audio.currentTime = stalledTime;
            audio.play().catch(() => {});
          } catch { /* ignore */ }
        }, 1200);
      }, { signal: listeners.signal });

      audio.addEventListener("ended", () => {
        const current = currentSongRef.current;
        if (current && repeatSongIdRef.current === current.id) {
          audio.currentTime = 0;
          waveformsRef.current.get(current.id)?.forEach(handle => handle.seekTo(0));
          setCurrentTimeState(0);
          audio.play().catch((err) => {
            if (!isInterruptedPlayError(err)) console.warn("[Player] repeat play() rejected:", err);
          });
          return;
        }
        const queue = queueRef.current;

        if (!current || !queue.length) {
          setCurrentTimeState(0);
          setIsPlayingState(false);
          postPausedState();
          return;
        }

        const currentIndex = queue.findIndex((s) => s.id === current.id);
        const nextSong = currentIndex >= 0 ? queue[currentIndex + 1] : null;

        waveformsRef.current.get(current.id)?.forEach(handle => handle.seekTo(0));
        setCurrentTimeState(0);

        if (!nextSong) {
          setIsPlayingState(false);
          writeStoredPlayerState({
            currentSong: current,
            currentTime: 0,
            duration: durationRef.current || current.duration || 0,
          });
          postPausedState();
          return;
        }

        playSongDirectlyRef.current(nextSong, true);
        scrollSongCardIntoView(nextSong.id);
      }, { signal: listeners.signal });

      audio.addEventListener("timeupdate", () => {
        if (!audio.duration || !isFinite(audio.duration)) return;

        const progress = audio.currentTime / audio.duration;
        const id = currentSongRef.current?.id;
        if (id) waveformsRef.current.get(id)?.forEach(handle => handle.seekTo(progress));

        setCurrentTimeState(audio.currentTime);
        setDurationState(audio.duration);

        const now = Date.now();
        if (
          currentSongRef.current &&
          !audio.paused &&
          now - lastStorageWriteTimeRef.current > STORAGE_WRITE_INTERVAL_MS
        ) {
          lastStorageWriteTimeRef.current = now;
          writeStoredPlayerState({
            currentSong: currentSongRef.current,
            currentTime: audio.currentTime,
            duration: audio.duration,
          });
        }

        if (!audio.paused && now - lastBroadcastTimeRef.current > 250) {
          lastBroadcastTimeRef.current = now;
          postPlayingState();
        }
        refreshPreloads();
      }, { signal: listeners.signal });

      audio.addEventListener("loadedmetadata", () => {
        if (isFinite(audio.duration)) setDurationState(audio.duration);
        if (SMOOTH_VOLUME_ENABLED) connectGainGraph(audio);
      }, { signal: listeners.signal });

      audio.addEventListener("error", () => {
        if (audio.error) {
          console.warn(`[Player] Audio error — code: ${audio.error.code}, message: ${audio.error.message}`);
        }
        setIsPlayingState(false);
        postPausedState();
      }, { signal: listeners.signal });
    }

    return audioRef.current;
  }

  const safePlay = useCallback(() => {
    const audio = getAudio();
    const current = currentSongRef.current;
    if (!current) return;

    takingPlaybackOwnershipRef.current = true;

    const remoteOwnerTabId = remoteOwnerTabIdRef.current;
    if (remoteOwnerTabId) {
      postPlayerMessage({
        type: "pause-request",
        tabId: tabIdRef.current,
        targetTabId: remoteOwnerTabId,
      });
    }

    loadSongSource(audio, current, true);
  }, [loadSongSource, postPlayerMessage]);

  const safePause = useCallback(() => {
    playRequestIdRef.current += 1;
    pendingPlayAfterManifestRef.current = false;

    const audio = getAudio();
    audio.pause();
    setIsPlayingState(false);

    if (currentSongRef.current) {
      lastStorageWriteTimeRef.current = Date.now();
      writeStoredPlayerState({
        currentSong: currentSongRef.current,
        currentTime: currentTimeRef.current,
        duration: durationRef.current,
      });
    }

    postPausedState();
  }, [postPausedState, setIsPlayingState]);

  const closePlayer = useCallback(() => {
    playRequestIdRef.current += 1;
    pendingSeekRequestIdRef.current += 1;

    const audio = audioRef.current;
    const current = currentSongRef.current;

    clearHoverPreload();
    clearPreparedAudio();
    if (audio) { audio.pause(); clearAudioSource(audio); }
    if (current) waveformsRef.current.get(current.id)?.forEach(handle => handle.seekTo(0));

    currentSongRef.current = null;
    repeatSongIdRef.current = null;
    setRepeatSongId(null);
    currentTimeRef.current = 0;
    durationRef.current = 0;
    progressSnapshotRef.current = { currentTime: 0, duration: 0 };
    remoteOwnerTabIdRef.current = null;
    takingPlaybackOwnershipRef.current = false;

    setCurrentSong(null);
    setIsPlayingState(false);
    setRemotePlayingInAnotherTab(false);
    emitProgressUpdate();
    emitPlaybackUpdate();

    window.localStorage.removeItem(PLAYER_STORAGE_KEY);
    postPlayerMessage({ type: "closed", tabId: tabIdRef.current });
  }, [clearAudioSource, clearHoverPreload, clearPreparedAudio, emitPlaybackUpdate, emitProgressUpdate, postPlayerMessage, setIsPlayingState]);

  const playSongDirectly = useCallback(
    (song: Song, shouldPlay?: boolean) => {
      const audio = getAudio();
      const remotePlaybackActive = remoteOwnerTabIdRef.current !== null;
      const wasPlaying = shouldPlay !== undefined
        ? shouldPlay
        : remotePlaybackActive || !audio.paused;

      if (wasPlaying) {
        takingPlaybackOwnershipRef.current = true;

        const remoteOwnerTabId = remoteOwnerTabIdRef.current;
        if (remoteOwnerTabId) {
          postPlayerMessage({
            type: "pause-request",
            tabId: tabIdRef.current,
            targetTabId: remoteOwnerTabId,
          });
        }
      }

      playRequestIdRef.current += 1;
      pendingSeekRequestIdRef.current += 1;
      pendingPlayAfterManifestRef.current = false;

      const previousSong = currentSongRef.current;
      if (previousSong) waveformsRef.current.get(previousSong.id)?.forEach(handle => handle.seekTo(0));

      if (!audio.paused) audio.pause();

      currentSongRef.current = song;
      setCurrentSong(song);
      setCurrentTimeState(0);
      setDurationState(song.duration || 0);
      emitPlaybackUpdate();

      lastStorageWriteTimeRef.current = Date.now();
      writeStoredPlayerState({ currentSong: song, currentTime: 0, duration: song.duration || 0 });

      loadSongSource(audio, song, wasPlaying);
    },
    [
      emitPlaybackUpdate,
      loadSongSource,
      postPlayerMessage,
      setCurrentTimeState,
      setDurationState,
    ],
  );

  playSongDirectlyRef.current = playSongDirectly;

  const togglePlayPause = useCallback(
    (song: Song) => {
      const audio = getAudio();
      if (currentSongRef.current?.id === song.id) {
        if (remoteOwnerTabIdRef.current) {
          safePlay();
          return;
        }

        if (audio.paused) { safePlay(); } else { safePause(); }
        return;
      }
      playSongDirectly(song, true);
    },
    [playSongDirectly, safePause, safePlay],
  );

  const seekTo = useCallback(
    (song: Song, progress: number, shouldPlay: boolean) => {
      let audio = getAudio();
      const isSameSong = currentSongRef.current?.id === song.id;
      const seekRequestId = ++pendingSeekRequestIdRef.current;
      const safeProgress = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
      const remotePlaybackActive = remoteOwnerTabIdRef.current !== null;
      const shouldContinuePlaying = shouldPlay || remotePlaybackActive;

      if (remotePlaybackActive && shouldContinuePlaying) {
        takingPlaybackOwnershipRef.current = true;
      }

      if (!isSameSong) {
        playRequestIdRef.current += 1;
        pendingPlayAfterManifestRef.current = false;

        const previousSong = currentSongRef.current;
        if (previousSong) waveformsRef.current.get(previousSong.id)?.forEach(handle => handle.seekTo(0));
        if (!audio.paused) audio.pause();

        currentSongRef.current = song;
        setCurrentSong(song);
        setIsPlayingState(false);
        setCurrentTimeState(0);
        setDurationState(song.duration || 0);
        emitPlaybackUpdate();
        const estimatedStartTime = Number.isFinite(song.duration) && song.duration > 0
          ? safeProgress * song.duration
          : undefined;
        audio = loadSongSource(audio, song, false, estimatedStartTime);
        if (PLAYBACK_ENVELOPE_ENABLED && shouldContinuePlaying) prepareGainContext(audio);

        lastStorageWriteTimeRef.current = Date.now();
        writeStoredPlayerState({ currentSong: song, currentTime: 0, duration: song.duration || 0 });
      }

      const visualDuration = isSameSong
        ? durationRef.current || song.duration || 0
        : song.duration || 0;
      waveformsRef.current.get(song.id)?.forEach(handle => handle.seekTo(safeProgress));
      if (visualDuration > 0 && Number.isFinite(visualDuration)) {
        setCurrentTimeState(safeProgress * visualDuration);
      }

      const applySeek = () => {
        if (seekRequestId !== pendingSeekRequestIdRef.current) return;
        if (currentSongRef.current?.id !== song.id) return;
        if (!audio.duration || !isFinite(audio.duration)) return;

        const targetTime = safeProgress * audio.duration;
        if (PLAYBACK_ENVELOPE_ENABLED) holdPlaybackEnvelope(gainGraphRef.current, audio);
        audio.currentTime = targetTime;
        if (PLAYBACK_ENVELOPE_ENABLED) releasePlaybackEnvelope(gainGraphRef.current, audio);
        setCurrentTimeState(targetTime);
        setDurationState(audio.duration);

        if (!isSameSong || !shouldContinuePlaying) {
          lastStorageWriteTimeRef.current = Date.now();
          writeStoredPlayerState({ currentSong: song, currentTime: targetTime, duration: audio.duration });
        }

        if (shouldContinuePlaying) {
          if (!audio.paused) { postPlayingState(); } else {
            if (PLAYBACK_ENVELOPE_ENABLED) prepareGainContext(audio);
            audio.play().catch((err) => {
              takingPlaybackOwnershipRef.current = false;
              if (!isInterruptedPlayError(err)) console.warn("[Player] play() rejected after seek:", err);
            });
          }
        } else {
          postPausedState();
        }
      };

      if (audio.readyState >= 1 && audio.duration && isFinite(audio.duration)) {
        applySeek();
      } else {
        audio.addEventListener("loadedmetadata", applySeek, { once: true });
      }
    },
    [emitPlaybackUpdate, loadSongSource, postPausedState, postPlayingState, prepareGainContext, setCurrentTimeState, setDurationState, setIsPlayingState],
  );

  const registerWaveform = useCallback((songId: string, handle: WaveformHandle) => {
    let handles = waveformsRef.current.get(songId);
    if (!handles) {
      handles = new Set();
      waveformsRef.current.set(songId, handles);
    }
    handles.add(handle);

    const progress = currentSongRef.current?.id === songId && durationRef.current > 0
      ? currentTimeRef.current / durationRef.current
      : 0;
    handle.seekTo(Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0);
  }, []);

  const unregisterWaveform = useCallback((songId: string, handle: WaveformHandle) => {
    const handles = waveformsRef.current.get(songId);
    if (!handles) return;
    handles.delete(handle);
    if (handles.size === 0) waveformsRef.current.delete(songId);
  }, []);

  const setQueue = useCallback((songs: Song[]) => {
    queueRef.current = songs;
    refreshPreloads();
  }, [refreshPreloads]);

  const navigateTrack = useCallback(
    (direction: "prev" | "next", forcePlay = false) => {
      const queue = queueRef.current;
      const current = currentSongRef.current;
      if (!queue.length || !current) return;

      const idx = queue.findIndex((s) => s.id === current.id);
      if (idx === -1) return;

      const nextIdx = direction === "next" ? idx + 1 : idx - 1;
      if (nextIdx < 0 || nextIdx >= queue.length) {
        setIsPlayingState(false);
        postPausedState();
        return;
      }

      const nextSong = queue[nextIdx];
      const shouldPlay =
        forcePlay ||
        remoteOwnerTabIdRef.current !== null ||
        !audioRef.current?.paused;
      playSongDirectly(nextSong, shouldPlay);
      scrollSongCardIntoView(nextSong.id);
    },
    [playSongDirectly, postPausedState, setIsPlayingState],
  );

  navigateTrackRef.current = navigateTrack;

  useEffect(() => {
    window.localStorage.removeItem(PLAYER_STORAGE_KEY);
  }, []);

  useEffect(() => {
    const applyStoredVolume = (storedValue: string | null) => {
      if (storedValue === null) return;
      const parsedVolume = Number(storedValue);
      if (!Number.isFinite(parsedVolume)) return;
      const nextVolume = Math.max(0, Math.min(1, parsedVolume));
      volumeRef.current = nextVolume;
      setVolumeState(nextVolume);
      applyAudioVolume(nextVolume);
    };

    try {
      applyStoredVolume(window.localStorage.getItem(VOLUME_STORAGE_KEY));
    } catch {
      // Ignore storage failures
    }

    const handleVolumeStorage = (event: StorageEvent) => {
      if (event.key !== VOLUME_STORAGE_KEY) return;
      applyStoredVolume(event.newValue);
    };

    window.addEventListener("storage", handleVolumeStorage);
    return () => window.removeEventListener("storage", handleVolumeStorage);
  }, [applyAudioVolume]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel(PLAYER_BROADCAST_CHANNEL);
    channelRef.current = channel;

    channel.onmessage = (event: MessageEvent<unknown>) => {
      const message = event.data;
      if (!isPlayerBroadcastMessage(message)) return;
      if (message.tabId === tabIdRef.current) return;

      if (message.type === "closed") {
        if (remoteOwnerTabIdRef.current === message.tabId) {
          remoteOwnerTabIdRef.current = null;
          setRemotePlayingInAnotherTab(false);
        }
        return;
      }

      if (message.type === "pause-request") {
        if (message.targetTabId !== tabIdRef.current) return;

        playRequestIdRef.current += 1;
        pendingPlayAfterManifestRef.current = false;

        const audio = getAudio();
        if (!audio.paused) audio.pause();
        setIsPlayingState(false);

        if (currentSongRef.current) {
          lastStorageWriteTimeRef.current = Date.now();
          writeStoredPlayerState({
            currentSong: currentSongRef.current,
            currentTime: currentTimeRef.current,
            duration: durationRef.current,
          });
        }

        postPausedState();
        return;
      }

      if (message.type === "paused") {
        if (remoteOwnerTabIdRef.current === message.tabId) {
          remoteOwnerTabIdRef.current = null;
          setRemotePlayingInAnotherTab(false);
          setIsPlayingState(false);
        }
        return;
      }

      if (takingPlaybackOwnershipRef.current) {
        return;
      }

      let audio = getAudio();
      const existing = currentSongRef.current;

      playRequestIdRef.current += 1;
      pendingSeekRequestIdRef.current += 1;
      pendingPlayAfterManifestRef.current = false;

      if (!audio.paused) {
        audio.pause();
      }

      if (existing?.id !== message.song.id) {
        if (existing) waveformsRef.current.get(existing.id)?.forEach(handle => handle.seekTo(0));
        currentSongRef.current = message.song;
        setCurrentSong(message.song);
        audio = loadSongSource(audio, message.song, false);
        emitPlaybackUpdate();
      }

      const nextDuration = message.duration || message.song.duration || 0;
      const elapsedSinceBroadcast = Math.max(0, (Date.now() - message.sentAt) / 1000);
      const projectedTime = (message.currentTime || 0) + elapsedSinceBroadcast;
      const safeTime = Math.max(
        0,
        nextDuration > 0 ? Math.min(projectedTime, nextDuration) : projectedTime,
      );

      const applyRemoteTime = () => {
        if (audioRef.current !== audio) return;
        try {
          if (audio.duration && isFinite(audio.duration)) {
            audio.currentTime = Math.max(0, Math.min(safeTime, audio.duration));
          }
        } catch { /* ignore */ }
      };

      if (audio.readyState >= 1) { applyRemoteTime(); }
      else { audio.addEventListener("loadedmetadata", applyRemoteTime, { once: true }); }

      const progress = nextDuration > 0 ? safeTime / nextDuration : 0;
      waveformsRef.current.get(message.song.id)?.forEach(handle => handle.seekTo(progress));

      remoteOwnerTabIdRef.current = message.tabId;
      setRemotePlayingInAnotherTab(true);
      setIsPlayingState(false);
      setCurrentTimeState(safeTime);
      setDurationState(nextDuration);

      writeStoredPlayerState({ currentSong: message.song, currentTime: safeTime, duration: nextDuration });
    };

    return () => {
      channel.close();
      if (channelRef.current === channel) channelRef.current = null;
    };
  }, [emitPlaybackUpdate, loadSongSource, setCurrentTimeState, setDurationState, setIsPlayingState]);

  useEffect(() => {
    window.addEventListener(CLOSE_PLAYER_EVENT, closePlayer);
    return () => window.removeEventListener(CLOSE_PLAYER_EVENT, closePlayer);
  }, [closePlayer]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible" || !currentSongRef.current) return;

      if (remoteOwnerTabIdRef.current) return;

      const audio = audioRef.current;
      if (!audio) return;
      setCurrentTimeState(audio.currentTime || currentTimeRef.current);
      setDurationState(
        audio.duration && isFinite(audio.duration) ? audio.duration : durationRef.current,
      );
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [setCurrentTimeState, setDurationState]);

  useEffect(() => {
    const sourceAt = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return "";
      const source = target.closest("[data-audio-preload-source]")?.getAttribute("data-audio-preload-source") ?? "";
      return /\.mp3(?:[?#]|$)/i.test(source) ? source : "";
    };
    const handlePointerOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const source = sourceAt(event.target);
      if (source && source !== sourceAt(event.relatedTarget)) beginSongPreload(source);
    };
    const handlePointerOut = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const source = sourceAt(event.target);
      if (source && source !== sourceAt(event.relatedTarget)) endSongPreload(source);
    };
    const clearHover = () => {
      clearHoverPreload();
      refreshPreloads();
    };
    document.addEventListener("pointerover", handlePointerOver, true);
    document.addEventListener("pointerout", handlePointerOut, true);
    document.addEventListener("pointercancel", clearHover, true);
    window.addEventListener("blur", clearHover);
    return () => {
      document.removeEventListener("pointerover", handlePointerOver, true);
      document.removeEventListener("pointerout", handlePointerOut, true);
      document.removeEventListener("pointercancel", clearHover, true);
      window.removeEventListener("blur", clearHover);
    };
  }, [beginSongPreload, endSongPreload, clearHoverPreload, refreshPreloads]);

  useEffect(() => {
    const handlePreloadVisibility = () => {
      if (document.visibilityState !== "visible") {
        clearHoverPreload();
        clearPreparedAudio();
      }
    };
    document.addEventListener("visibilitychange", handlePreloadVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handlePreloadVisibility);
      clearHoverPreload();
      clearPreparedAudio();
      destroyHls();
      if (SMOOTH_VOLUME_ENABLED) {
        disconnectGainGraph();
        const context = gainContextRef.current;
        gainContextRef.current = null;
        if (context && context.state !== "closed") void context.close().catch(() => {});
      }
    };
  }, [clearHoverPreload, clearPreparedAudio, destroyHls, disconnectGainGraph]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.code === "Space") {
        e.preventDefault();
        const audio = getAudio();
        if (currentSongRef.current) {
          const remoteOwnerTabId = remoteOwnerTabIdRef.current;
          if (remoteOwnerTabId) {
            postPlayerMessage({
              type: "pause-request",
              tabId: tabIdRef.current,
              targetTabId: remoteOwnerTabId,
            });
          } else if (audio.paused) {
            safePlay();
          } else {
            safePause();
          }
        }
      }
      if (e.code === "ArrowDown") { e.preventDefault(); navigateTrackRef.current("next"); }
      if (e.code === "ArrowUp") { e.preventDefault(); navigateTrackRef.current("prev"); }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [postPlayerMessage, safePause, safePlay]);

  const playerValue = useMemo(() => {
    const value = {
      currentSong,
      isPlaying,
      remotePlayingInAnotherTab,
      volume,
      setVolume,
      togglePlayPause,
      seekTo,
      registerWaveform,
      unregisterWaveform,
      setQueue,
      navigateTrack,
      repeatSongId,
      toggleRepeatSong,
      closePlayer,
    } as PlayerContextType;

    Object.defineProperties(value, {
      currentTime: { enumerable: true, get: () => currentTimeRef.current },
      duration: { enumerable: true, get: () => durationRef.current },
    });

    return value;
  }, [
    currentSong,
    isPlaying,
    remotePlayingInAnotherTab,
    volume,
    setVolume,
    togglePlayPause,
    seekTo,
    registerWaveform,
    unregisterWaveform,
    setQueue,
    navigateTrack,
    repeatSongId,
    toggleRepeatSong,
    closePlayer,
  ]);

  return (
    <PlayerContext.Provider value={playerValue}>
      <PlayerProgressContext.Provider value={progressStore}>
        <PlaybackStoreContext.Provider value={playbackStore}>
          {children}
        </PlaybackStoreContext.Provider>
      </PlayerProgressContext.Provider>
    </PlayerContext.Provider>
  );
}

function usePlayerContext() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}

export function usePlayer() {
  return usePlayerContext();
}

export function usePlayerProgress() {
  const store = useContext(PlayerProgressContext);
  if (!store) throw new Error("usePlayerProgress must be used within PlayerProvider");
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function useIsCurrentSong(songId: string) {
  const store = useContext(PlaybackStoreContext);
  if (!store) throw new Error("useIsCurrentSong must be used within PlayerProvider");
  return useSyncExternalStore(
    store.subscribe,
    () => store.getSongId() === songId,
    () => false,
  );
}

export function useIsCurrentSongPlaying(songId: string) {
  const store = useContext(PlaybackStoreContext);
  if (!store) throw new Error("useIsCurrentSongPlaying must be used within PlayerProvider");
  return useSyncExternalStore(
    store.subscribe,
    () => store.getSongId() === songId && store.getIsPlaying(),
    () => false,
  );
}

export function useHasCurrentSong() {
  const store = useContext(PlaybackStoreContext);
  if (!store) throw new Error("useHasCurrentSong must be used within PlayerProvider");
  return useSyncExternalStore(
    store.subscribe,
    () => Boolean(store.getSongId()),
    () => false,
  );
}
