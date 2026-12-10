"use client";

import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Link from "next/link";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import type { CuratedPlaylist } from "@/lib/curatedPlaylists";
import type { DiscoverSectionShelfState } from "@/lib/discoverSections";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import { buildWaveformBars, parseWaveformPeaks } from "@filmwave/shared";
import AddToPlaylistModal from "@/components/AddToPlaylistModal";
import type { Song } from "@/lib/types";
import { useSongs } from "@/hooks/useSongs";
import DiscoverModeNav from "../DiscoverModeNav";
import styles from "../Explore.module.css";
import carouselStyles from "../../discover3/Discover3MixedCarousel.module.css";

import { gridGeometry, MIN_ZOOM, MAX_ZOOM, DETAIL_ZOOM, makeNeighbourhoods, createTrailSimilarity, visibleTiles, zoomAt, extendTrail, collapseBranch, type Camera, type Point, type SpatialTile, type TrailTile } from "./spatialLayout";

type ArtistPhoto = { id: string; name: string; slug: string; designation?: string | null; track_count?: number; hero_image_url?: string | null; profile_image_url?: string | null; hero_image_position_x?: number; hero_image_position_y?: number };

type DiscoveryContent = {
  title: string;
  kind: "Artist" | "Album" | "Curated playlist" | "Mood collection";
  href: string;
  image: string | null;
  imagePosition?: string;
  subtitle?: string;
  founding?: boolean;
  playlistId?: number;
};

// Reserve one in five world-coordinate cells for editorial content.
function discoveryContentAt(key: string, groups: DiscoveryContent[][]) {
  const [, rawCol, rawRow] = key.split(":");
  const col = Number(rawCol), row = Number(rawRow);
  const mod = (n: number, m: number) => ((n % m) + m) % m;
  if (!Number.isInteger(col) || !Number.isInteger(row) || mod(col + 2 * row, 5) !== 2) return undefined;
  const group = groups[mod(Math.floor((col + 2 * row) / 5) + row, groups.length)];
  if (!group.length) return undefined;
  const hash = (Math.imul(col, 374761393) ^ Math.imul(row, 668265263)) >>> 0;
  return group[hash % group.length];
}

function ActiveWaveformGradient({ id, inputRef }: { id: string; inputRef: React.RefObject<HTMLInputElement | null> }) {
  const { currentTime, duration } = usePlayerProgress();
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  useEffect(() => {
    if (inputRef.current) inputRef.current.value = String(progress);
  }, [inputRef, progress]);
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="160" y2="0">
      <stop offset={progress} stopColor="var(--waveform-progress)" />
      <stop offset={progress} stopColor="var(--waveform-color)" />
    </linearGradient>
  );
}

const TileWaveform = memo(function TileWaveform({ song, active, onSeek }: { song: Song; active: boolean; onSeek: (progress: number) => void }) {
  const gradientId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const bars = useMemo(() => buildWaveformBars(parseWaveformPeaks(song.waveformPeaks), 160, { barWidth: 1, barGap: 0.6, minBarHeight: 1, maxBarHeight: 24 }), [song.waveformPeaks]);
  useEffect(() => {
    if (!active && inputRef.current) inputRef.current.value = "0";
  }, [active]);
  return (
    <div className={styles.tileWaveform} data-tile-control>
      <svg className={styles.tileWaveformSvg} viewBox="0 0 160 24" preserveAspectRatio="none" aria-hidden="true">
        {active && <defs><ActiveWaveformGradient id={gradientId} inputRef={inputRef} /></defs>}
        <g fill={active ? `url(#${gradientId})` : "var(--waveform-color)"}>
          {bars.length ? bars.map((height, index) => (
            <rect key={index} x={index * 1.6} y={(24 - height) / 2} width={1} height={height} />
          )) : <rect x="0" y="11" width="160" height="2" />}
        </g>
      </svg>
      <input ref={inputRef} className={styles.tileWaveformSeek} type="range" min={0} max={1} step={.001} defaultValue={0}
        aria-label={`Seek ${song.title}`} onChange={event => onSeek(Number(event.currentTarget.value))} />
    </div>
  );
});

type ExploreTileProps = {
  tileKey: string; song: Song; x: number; y: number; tileSize: number;
  backgroundTile: boolean; focused: boolean; hidden: boolean; closing: boolean;
  branch: boolean; branchOpen: boolean; fromX: string; fromY: string;
  active: boolean; isPlaying: boolean; hovered: boolean; clearing: boolean;
  onHover: React.Dispatch<React.SetStateAction<string | null>>;
  onPlay: (song: Song) => void;
  onTrail: (tile: SpatialTile, branchOpen: boolean) => void;
  onPlaylist: (song: Song) => void;
  onSeek: (song: Song, progress: number, play: boolean) => void;
};

const ExploreTile = memo(function ExploreTile({
  tileKey: key, song, x, y, tileSize, backgroundTile, focused, hidden, closing,
  branch, branchOpen, fromX, fromY, active, isPlaying,
  hovered, clearing, onHover, onPlay, onTrail, onPlaylist, onSeek,
}: ExploreTileProps) {
  return (
    <article className={`${styles.tile} ${styles.songCarouselTile}`} data-active={active} data-hidden={hidden} inert={(backgroundTile && focused) || hidden || closing || undefined} data-trail={!backgroundTile} data-branch={branch} data-branch-open={branchOpen} data-closing={closing} onPointerEnter={() => onHover(key)} onPointerLeave={() => onHover(prev => prev === key ? null : prev)} onFocusCapture={() => onHover(key)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) onHover(prev => prev === key ? null : prev); }} style={{ left: x, top: y, width: tileSize, height: tileSize, transform: backgroundTile ? undefined : "translate3d(0,0,0)", "--explore-tile-size": `${tileSize}px`, "--trail-from-x": fromX, "--trail-from-y": fromY } as CSSProperties}>
      <div className={carouselStyles.item}>
        <div className={carouselStyles.card}>
          <button className={carouselStyles.songCardTarget} type="button" tabIndex={-1} aria-label={`${isPlaying ? "Pause" : "Play"} ${song.title}`} onClick={() => onPlay(song)} />
          {song.coverArt && <img className={carouselStyles.songBackdrop} src={song.coverArt} alt="" draggable={false} loading={backgroundTile ? "lazy" : "eager"} decoding="async" />}
          <div className={styles.songTileVisual}>
            <div className={styles.songTileArtwork}>
              <div className={carouselStyles.songArtFrame}>
                {song.coverArt && <img className={carouselStyles.songArt} src={song.coverArt} alt="" draggable={false} loading={backgroundTile ? "lazy" : "eager"} decoding="async" />}
              </div>
              <TileWaveform song={song} active={active} onSeek={progress => onSeek(song, progress, active ? isPlaying : true)} />
            </div>
          </div>
          <div className={carouselStyles.songInfo}>
            <button className={carouselStyles.play} type="button" data-tile-control aria-label={`${isPlaying ? "Pause" : "Play"} ${song.title}`} onClick={() => onPlay(song)}><PlaybackStateIcon playing={isPlaying} size={17} /></button>
            <span className={carouselStyles.songCopy}><span>{song.title}</span><span>{song.artist}</span></span>
          <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileAdd}`} aria-label={`Add ${song.title} to playlist`} onClick={() => onPlaylist(song)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/></svg>
          </button>
          </div>
      <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileSimilar}`} aria-label={branchOpen ? `Close trail from ${song.title}` : `Find music similar to ${song.title}`} aria-expanded={branchOpen} title={branchOpen ? "Close trail" : "Find similar music"} disabled={clearing} onClick={() => onTrail({ key, song, x, y, size: tileSize }, branchOpen)}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">{branchOpen ? <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/> : <><circle cx="8" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/><circle cx="16" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/></>}</svg>
      </button>
        </div>
      </div>
    </article>
  );
});


function ExploreContentTile({ content, tileStyle, focused, playableById, playlistRequests, currentSongId, isPlaying, onPlaylistPreview }: {
  content: DiscoveryContent;
  tileStyle: CSSProperties;
  focused: boolean;
  playableById: ReadonlyMap<string, Song>;
  playlistRequests: Map<number, Promise<string[]>>;
  currentSongId?: string;
  isPlaying: boolean;
  onPlaylistPreview: (song: Song, queue: Song[]) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const [songIds, setSongIds] = useState<string[]>([]);
  const playlistId = content.playlistId;
  useEffect(() => {
    if (playlistId === undefined || !ref.current) return;
    let cancelled = false;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      let request = playlistRequests.get(playlistId);
      if (!request) {
        request = fetch(`/api/curated-playlists/${encodeURIComponent(String(playlistId))}/songs`)
          .then(response => {
            if (!response.ok) throw new Error("Unable to load playlist previews");
            return response.json();
          })
          .then(data => Array.isArray(data) ? data.flatMap((song: { id?: string }) => typeof song.id === "string" ? [song.id] : []) : []);
        playlistRequests.set(playlistId, request);
        void request.catch(() => { if (playlistRequests.get(playlistId) === request) playlistRequests.delete(playlistId); });
      }
      void request.then(ids => { if (!cancelled) setSongIds(ids); }).catch(() => {});
    });
    observer.observe(ref.current);
    return () => { cancelled = true; observer.disconnect(); };
  }, [playlistId, playlistRequests]);
  const queue = useMemo(() => songIds.flatMap(id => {
    const song = playableById.get(id);
    return song ? [song] : [];
  }), [songIds, playableById]);
  const circles = queue.filter(song => song.coverArt).slice(0, 8);
  const arrow = <span className={carouselStyles.arrow}><ArrowUpRightIcon size={30} strokeWidth={1.5} /></span>;
  const label = `Explore ${content.kind.toLowerCase()}: ${content.title}`;
  return (
    <article ref={ref} className={`${styles.tile} ${styles.carouselTile}`} data-trail="false" inert={focused || undefined} style={tileStyle}>
      <div className={carouselStyles.item}>
        {playlistId !== undefined ? (
          <div className={`${carouselStyles.card} ${carouselStyles.playlistCard}`}>
            <Link className={carouselStyles.playlistCardLink} href={content.href} prefetch={false} draggable={false} aria-label={label} />
            <span className={carouselStyles.playlistTop}>{content.kind === "Mood collection" ? "Mood collections" : "Playlists"}</span>
            <div className={carouselStyles.playlistBottom}>
              <div className={carouselStyles.circles}>
                {circles.map((song, index) => {
                  const extra = index >= 3;
                  const playing = currentSongId === song.id && isPlaying;
                  return (
                    <button key={index} type="button" data-tile-control
                      className={`${carouselStyles.circlePreview}${extra ? ` ${carouselStyles.extraCircle}` : ""}`}
                      style={extra ? { "--circle-enter-delay": `${65 + (index - 3) * 45}ms` } as CSSProperties : undefined}
                      aria-label={`${playing ? "Pause" : "Play"} ${song.title}`}
                      data-playing={playing ? "true" : undefined}
                      disabled={!song.audioUrl}
                      onClick={() => onPlaylistPreview(song, queue)}>
                      <img src={song.coverArt || ""} alt="" draggable={false} loading="lazy" />
                      <span className={carouselStyles.circlePlayIcon} aria-hidden="true"><PlaybackStateIcon playing={playing} size={17} /></span>
                    </button>
                  );
                })}
              </div>
              <span className={carouselStyles.playlistLabel}><svg width={18} height={18} viewBox="59.9 2.59 21.97 20.34" fill="currentColor" aria-hidden="true">
                <path d="M71.49,2.59h1.93v10.17h-1.93V2.59Z"/>
                <path d="M68.36,12.76h1.93v10.17h-1.93v-10.17Z"/>
                <path d="M65.22,6.61h1.93v6.15h-1.93v-6.15Z"/>
                <path d="M74.62,12.77h1.93v6.15h-1.93v-6.15Z"/>
                <path d="M77.75,9.37h1.93v3.39h-1.93v-3.39Z"/>
                <path d="M62.09,12.77h1.93v3.39h-1.93v-3.39Z"/>
              </svg> Discover</span>
              <div className={carouselStyles.playlistTitle}>{content.title}</div>
              <span className={carouselStyles.pill}>{content.subtitle ?? `${queue.length} songs`}</span>
            </div>
            {arrow}
          </div>
        ) : (
          <Link className={carouselStyles.card} href={content.href} prefetch={false} draggable={false} aria-label={label}>
            {content.kind === "Album" ? (
              <div className={styles.albumRecordVisual} aria-hidden="true">
                <span className={styles.albumRecordDisc}>
                  <span className={styles.albumRecordLabel}>{content.image && <img src={content.image} alt="" draggable={false} loading="lazy" decoding="async" />}</span>
                </span>
                <span className={styles.albumRecordSleeve}>{content.image && <img src={content.image} alt="" draggable={false} loading="lazy" decoding="async" />}</span>
              </div>
            ) : (
              <>
                {content.image && <img className={carouselStyles.artistImage} src={content.image} alt="" draggable={false} loading="lazy" decoding="async" style={{ objectPosition: content.imagePosition }} />}
                <span className={carouselStyles.artistShade} />
              </>
            )}
            {content.founding && <img className={carouselStyles.mark} src="/founding-artist-mark.svg" alt="Founding Artist" draggable={false} />}
            {content.kind === "Album" && <span className={carouselStyles.playlistTop}>Album</span>}
            <div className={carouselStyles.playlistBottom}>
              <div className={carouselStyles.playlistTitle}>{content.title}</div>
              {content.subtitle && <span className={carouselStyles.pill}>{content.subtitle}</span>}
            </div>
            {arrow}
          </Link>
        )}
      </div>
    </article>
  );
}

export default function ExplorePage() {
  const { songs, loading, error } = useSongs();
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();
  const [playlistSong, setPlaylistSong] = useState<Song | null>(null);
  const [hoveredTile, setHoveredTile] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Record<string, ArtistPhoto>>({});
  const [collections, setCollections] = useState<DiscoveryContent[]>([]);
  const playlistRequests = useRef(new Map<number, Promise<string[]>>());
  const [albums, setAlbums] = useState<DiscoveryContent[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraFrame = useRef<number | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const viewGeometry = useRef({ width: 0, height: 0, pitch: 1 });
  const visibleBounds = useRef("");
  const warmedArtwork = useRef(new Map<string, HTMLImageElement>());
  const initialWarmupDone = useRef(false);
  const [trail, setTrail] = useState<TrailTile[]>([]);
  const [closingKeys, setClosingKeys] = useState<Set<string>>(new Set());
  const activeTrail = useMemo(() => trail.filter(node => !closingKeys.has(node.key)), [trail, closingKeys]);
  const clearing = closingKeys.size > 0;
  const [trailMessage, setTrailMessage] = useState("");
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchPointers = useRef(new Map<number, Point>());
  const pinchRef = useRef<{ distance: number; center: Point } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const playable = useMemo(() => songs.filter(song => Boolean(song.audioUrl)), [songs]);
  const playableById = useMemo(() => new Map(playable.map(song => [song.id, song])), [playable]);
  const neighbourhoods = useMemo(() => makeNeighbourhoods(playable), [playable]);
  const trailSimilarity = useMemo(() => createTrailSimilarity(playable), [playable]);
  const grid = useMemo(() => gridGeometry(size.width), [size.width]);
  const discoveryGroups = useMemo(() => {
    const artists: DiscoveryContent[] = Object.values(photos)
      .filter(artist => artist.name && artist.slug && (artist.hero_image_url || artist.profile_image_url))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(artist => ({
        kind: "Artist",
        title: artist.name,
        href: `/artists/${encodeURIComponent(artist.slug)}`,
        image: artist.hero_image_url || artist.profile_image_url || null,
        imagePosition: `${artist.hero_image_position_x ?? 50}% ${artist.hero_image_position_y ?? 50}%`,
        subtitle: typeof artist.track_count === "number" ? `${artist.track_count} ${artist.track_count === 1 ? "song" : "songs"}` : undefined,
        founding: artist.name.trim().toLowerCase() === "judah earl" || /founding/i.test(artist.designation || ""),
      }));
    return [
      artists,
      collections.filter(item => item.kind === "Curated playlist"),
      albums,
      collections.filter(item => item.kind === "Mood collection"),
    ];
  }, [photos, collections, albums]);

  const paintCamera = useCallback((next: Camera) => {
    const world = worldRef.current;
    if (world) {
      world.style.transform = `translate3d(${-next.x * next.zoom}px,${-next.y * next.zoom}px,0) scale(${next.zoom})`;
      world.style.setProperty("--similar-control-scale", String(1 / Math.min(1, next.zoom)));
    }
  }, []);

  const updateCamera = useCallback((next: Camera, force = false) => {
    cameraRef.current = next;
    paintCamera(next);
    const { width, height, pitch } = viewGeometry.current;
    // Keep React updates tied to the same grid boundaries as visibleTiles.
    const bounds = [
      Math.floor(next.x / pitch), Math.ceil((next.x + width / next.zoom) / pitch),
      ...[0, 1, 2].flatMap(col => [
        Math.floor((next.y - col * pitch / 3) / pitch),
        Math.ceil((next.y + height / next.zoom - col * pitch / 3) / pitch),
      ]),
      next.zoom <= MIN_ZOOM, next.zoom >= MAX_ZOOM,
    ].join(":");
    if (force || bounds !== visibleBounds.current) {
      visibleBounds.current = bounds;
      setCamera(next);
    }
  }, [paintCamera]);

  useLayoutEffect(() => {
    viewGeometry.current = { width: size.width, height: size.height, pitch: grid.pitch };
    updateCamera(cameraRef.current, true);
  }, [size.width, size.height, grid.pitch, updateCamera]);

  const stopCameraAnimation = useCallback(() => {
    if (cameraFrame.current !== null) cancelAnimationFrame(cameraFrame.current);
    cameraFrame.current = null;
  }, []);

  const animateCamera = useCallback((next: Camera) => {
    stopCameraAnimation();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { updateCamera(next, true); return; }
    const start = cameraRef.current;
    let started: number | undefined;
    function frame(now: number) {
      started ??= now;
      const t = Math.min(1, (now - started) / 380);
      const progress = 1 - Math.pow(1 - t, 3);
      updateCamera({ x: start.x + (next.x - start.x) * progress, y: start.y + (next.y - start.y) * progress, zoom: start.zoom + (next.zoom - start.zoom) * progress }, t === 1);
      cameraFrame.current = t < 1 ? requestAnimationFrame(frame) : null;
    }
    cameraFrame.current = requestAnimationFrame(frame);
  }, [stopCameraAnimation, updateCamera]);

  const zoomBy = useCallback((factor: number) => {
    const el = viewportRef.current;
    if (!el) return;
    animateCamera(zoomAt(cameraRef.current, cameraRef.current.zoom * factor, { x: el.clientWidth / 2, y: el.clientHeight / 2 }));
  }, [animateCamera]);

  const focusPoint = useCallback((point: Point, zoom: number) => {
    const el = viewportRef.current;
    if (!el) return;
    animateCamera({ zoom, x: point.x - el.clientWidth / (2 * zoom), y: point.y - el.clientHeight / (2 * zoom) });
  }, [animateCamera]);

  useEffect(() => () => {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    if (cameraFrame.current !== null) cancelAnimationFrame(cameraFrame.current);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/artists/directory", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data?.artists)) {
          setPhotos(Object.fromEntries((data.artists as ArtistPhoto[]).map(artist => [artist.id, artist])));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const get = async (url: string) => {
      const response = await fetch(url, { signal: controller.signal });
      return response.ok ? response.json() : null;
    };
    void Promise.all([
      get("/api/curated-playlists"),
      get("/api/discover-sections").catch(() => null),
    ]).then(([data, sections]: [CuratedPlaylist[] | null, DiscoverSectionShelfState | null]) => {
      if (controller.signal.aborted || !Array.isArray(data)) return;
      const moodIds = new Set((sections?.discover_moods ?? []).map(item => item.playlist_id));
      setCollections(data
        .filter(playlist => playlist.name && Number.isFinite(playlist.id) && (moodIds.has(playlist.id) || !playlist.discover_section))
        .sort((a, b) => a.id - b.id)
        .map(playlist => ({
          kind: moodIds.has(playlist.id) ? "Mood collection" : "Curated playlist",
          title: playlist.name,
          href: `/curated-playlists/${encodeURIComponent(String(playlist.id))}`,
          image: playlist.cover_image_url || playlist.feature_cover_image_url || null,
          subtitle: typeof playlist.song_count === "number" ? `${playlist.song_count} songs` : undefined,
          playlistId: playlist.id,
        })));
    }).catch(() => {});
    void get("/api/explore/albums").then(data => {
      if (!controller.signal.aborted && Array.isArray(data)) setAlbums(data);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      stopCameraAnimation();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1;
      const current = cameraRef.current;
      if (event.ctrlKey || event.metaKey) {
        const rect = el.getBoundingClientRect();
        updateCamera(zoomAt(current, current.zoom * Math.exp(-event.deltaY * unit * .004), { x: event.clientX - rect.left, y: event.clientY - rect.top }));
        return;
      }
      updateCamera({ ...current, x: current.x + (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * unit / current.zoom, y: current.y + (event.shiftKey && !event.deltaX ? 0 : event.deltaY) * unit / current.zoom });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); el.removeEventListener("wheel", wheel); };
  }, [stopCameraAnimation, updateCamera]);

  const focused = activeTrail.length > 0;
  const tiles = useMemo(() => {
    if ((!playable.length && !loading) || !size.width || !size.height) return [];
    return visibleTiles(camera, size.width, size.height, neighbourhoods, grid, 2);
  }, [camera, size, neighbourhoods, playable.length, loading, grid]);

  const trailByKey = useMemo(() => new Map(trail.map(tile => [tile.key, tile])), [trail]);
  const sourceKeys = new Set(activeTrail.map(tile => tile.sourceKey).filter(Boolean));
  const backgroundTiles = useMemo(() => tiles.map(tile => ({ ...tile, trailNode: undefined as TrailTile | undefined })), [tiles]);
  const trailTiles = useMemo(() => trail.map(tile => ({ ...tile, trailNode: tile })), [trail]);

  const warmTrailArtwork = useCallback((nodes: TrailTile[]) => {
    const cache = warmedArtwork.current;
    for (const node of nodes) {
      const artist = node.song.artistId ? photos[node.song.artistId] : undefined;
      const url = artist?.hero_image_url || artist?.profile_image_url || node.song.coverArt;
      if (!url || cache.has(url)) continue;
      // Keep the warm cache bounded; never preload the entire catalogue.
      if (cache.size >= 24) cache.delete(cache.keys().next().value!);
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      cache.set(url, image);
      image.src = url;
      void image.decode().catch(() => {
        if (cache.get(url) === image) cache.delete(url);
      });
    }
  }, [photos]);

  useEffect(() => {
    if (initialWarmupDone.current || !playable.length || !size.width || !size.height || !Object.keys(photos).length || focused) return;
    // Predict a few initial branches only after the visible grid has painted.
    const visible = visibleTiles(cameraRef.current, size.width, size.height, neighbourhoods, grid, 0);
    const sources = visible.filter(tile => tile.song && tile.x + tile.size > cameraRef.current.x && tile.y + tile.size > cameraRef.current.y &&
      tile.x < cameraRef.current.x + size.width / cameraRef.current.zoom && tile.y < cameraRef.current.y + size.height / cameraRef.current.zoom);
    const chosen = sources.filter((tile, index) => sources.findIndex(other => other.song?.id === tile.song?.id) === index).slice(0, 3);
    if (!chosen.length) return;
    const warm = () => {
      initialWarmupDone.current = true;
      for (const source of chosen) warmTrailArtwork(extendTrail([], source, playable, Infinity, trailSimilarity).slice(1));
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm);
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 300);
    return () => window.clearTimeout(id);
  }, [playable, size.width, size.height, photos, focused, neighbourhoods, grid, trailSimilarity, warmTrailArtwork]);

  useEffect(() => {
    if (!hoveredTile || clearing) return;
    const source = trailByKey.get(hoveredTile) ?? tiles.find(tile => tile.key === hoveredTile);
    if (!source?.song || trail.some(node => node.parentKey === source.key)) return;
    // A short dwell avoids fetching artwork for every tile crossed by the mouse.
    const id = window.setTimeout(() => {
      const next = extendTrail(trail, source, playable, Infinity, trailSimilarity);
      if (next !== trail) warmTrailArtwork(next.slice(trail.length));
    }, 80);
    return () => window.clearTimeout(id);
  }, [hoveredTile, clearing, trail, trailByKey, tiles, playable, trailSimilarity, warmTrailArtwork]);

  const findSimilar = useCallback((tile: SpatialTile) => {
    if (clearing) return;
    const source = trail.find(node => node.key === tile.key) ?? tile;
    const next = extendTrail(trail, source, playable, Infinity, trailSimilarity);
    if (next === trail) {
      setTrailMessage(trail.some(node => node.parentKey === source.key) ? "This song's trail is already open." : "No more matching tracks in this trail.");
      return;
    }
    const retainedKeys = new Set(trail.map(node => node.key));
    warmTrailArtwork(next.filter(node => !retainedKeys.has(node.key)));
    setTrailMessage("");
    setTrail(next);
    const el = viewportRef.current;
    const added = next.filter(node => !retainedKeys.has(node.key));
    const parentKey = added.find(node => node.parentKey)?.parentKey;
    const branch = next.filter(node => node.key === parentKey || added.some(addedNode => addedNode.key === node.key));
    if (el && branch.length) {
      const left = Math.min(...branch.map(node => node.x));
      const top = Math.min(...branch.map(node => node.y));
      const right = Math.max(...branch.map(node => node.x + node.size));
      const bottom = Math.max(...branch.map(node => node.y + node.size));
      const zoom = Math.max(DETAIL_ZOOM + .05, Math.min(cameraRef.current.zoom, (el.clientWidth - 64) / (right - left), (el.clientHeight - (currentSong ? 148 : 100)) / (bottom - top)));
      focusPoint({ x: (left + right) / 2, y: (top + bottom) / 2 }, zoom);
    }
  }, [clearing, trail, playable, trailSimilarity, currentSong, focusPoint, warmTrailArtwork]);

  const closeTrails = useCallback((next: TrailTile[]) => {
    if (clearing) return;
    if (!next.length) zoomBy(1 / cameraRef.current.zoom);
    const remaining = new Set(next.map(node => node.key));
    setClosingKeys(new Set(trail.filter(node => !remaining.has(node.key)).map(node => node.key)));
    setTrailMessage("");
    clearTimer.current = setTimeout(() => {
      setTrail(next);
      setClosingKeys(new Set());
      clearTimer.current = null;
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 560);
  }, [clearing, trail, zoomBy]);

  const onPlay = useCallback((song: Song) => { setQueue(playable); togglePlayPause(song); }, [setQueue, playable, togglePlayPause]);
  const onPlaylistPreview = useCallback((song: Song, queue: Song[]) => { setQueue(queue); togglePlayPause(song); }, [setQueue, togglePlayPause]);
  const onSeek = useCallback((song: Song, progress: number, play: boolean) => { setQueue(playable); seekTo(song, progress, play); }, [setQueue, playable, seekTo]);
  const onTrail = useCallback((tile: SpatialTile, branchOpen: boolean) => {
    if (branchOpen) closeTrails(collapseBranch(trail, tile.key));
    else findSimilar(tile);
  }, [closeTrails, trail, findSimilar]);

  useEffect(() => {
    if (!focused || playlistSong || clearing) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      closeTrails([]);
      viewportRef.current?.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [focused, playlistSong, clearing, closeTrails]);

  function pinchGeometry() {
    const points = [...touchPointers.current.values()];
    if (points.length < 2) return null;
    const [a, b] = points;
    return { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('[data-tile-control]')) {
      if (!pinchRef.current) suppressClick.current = false;
      return;
    }
    stopCameraAnimation();
    if (event.pointerType === "touch") {
      touchPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPointers.current.size >= 2) {
        pinchRef.current = pinchGeometry();
        dragRef.current = null;
        suppressClick.current = true;
        for (const id of touchPointers.current.keys()) event.currentTarget.setPointerCapture(id);
        return;
      }
    }
    if (!event.isPrimary) return;
    suppressClick.current = false;
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (touchPointers.current.has(event.pointerId)) {
      touchPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const next = pinchGeometry();
      const previous = pinchRef.current;
      if (next && previous) {
        const rect = event.currentTarget.getBoundingClientRect();
        const current = cameraRef.current;
        const zoomed = zoomAt(current, current.zoom * next.distance / previous.distance, { x: previous.center.x - rect.left, y: previous.center.y - rect.top });
        updateCamera({ ...zoomed, x: zoomed.x - (next.center.x - previous.center.x) / zoomed.zoom, y: zoomed.y - (next.center.y - previous.center.y) / zoomed.zoom });
        pinchRef.current = next;
        return;
      }
    }
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    const current = cameraRef.current;
    updateCamera({ ...current, x: current.x - dx / current.zoom, y: current.y - dy / current.zoom });
  }
  function endDrag(event: PointerEvent<HTMLDivElement>) {
    touchPointers.current.delete(event.pointerId);
    if (touchPointers.current.size < 2) pinchRef.current = null;
    if (dragRef.current?.id === event.pointerId) dragRef.current = null;
  }

  const renderTile = ({ key, song, x, y, size: tileSize, trailNode }: SpatialTile & { trailNode?: TrailTile }) => {
          const backgroundTile = !trailNode;
          const hidden = backgroundTile && sourceKeys.has(key);
          const parent = trailNode?.parentKey ? trailByKey.get(trailNode.parentKey) : undefined;
          const tileStyle = { left: x, top: y, width: tileSize, height: tileSize, transform: backgroundTile ? undefined : "translate3d(0,0,0)", "--trail-from-x": parent ? `${parent.x + parent.size / 2 - x - tileSize / 2}px` : "0px", "--trail-from-y": parent ? `${parent.y + parent.size / 2 - y - tileSize / 2}px` : "0px" } as CSSProperties;
          if (!song) return <div key={key} aria-hidden="true" className={`${styles.tile} ${styles.skeletonTile}`} style={tileStyle} />;
          const content = backgroundTile && !hidden ? discoveryContentAt(key, discoveryGroups) : undefined;
          if (content) return <ExploreContentTile key={`${key}:${content.href}`} content={content} tileStyle={tileStyle} focused={focused}
            playableById={playableById} playlistRequests={playlistRequests.current} currentSongId={currentSong?.id} isPlaying={isPlaying}
            onPlaylistPreview={onPlaylistPreview} />;
          const active = currentSong?.id === song.id;
          const branchOpen = Boolean(trailNode && trail.some(node => node.parentKey === key));
          return <ExploreTile key={key} tileKey={key} song={song} x={x} y={y} tileSize={tileSize}
            backgroundTile={backgroundTile} focused={focused} hidden={hidden} closing={closingKeys.has(key)}
            branch={Boolean(parent)} branchOpen={branchOpen}
            fromX={String(tileStyle["--trail-from-x" as keyof CSSProperties])} fromY={String(tileStyle["--trail-from-y" as keyof CSSProperties])}
            active={active} isPlaying={active && isPlaying}
            hovered={hoveredTile === key} clearing={clearing} onHover={setHoveredTile}
            onPlay={onPlay} onTrail={onTrail} onPlaylist={setPlaylistSong} onSeek={onSeek} />;
  };

  return (
    <main className={styles.page}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <div className={styles.gridShell}>
      <DiscoverModeNav active="explore" />
      <div ref={viewportRef} className={styles.viewport} tabIndex={0} role="region" aria-label="Explore songs, artists, albums and collections. Drag or scroll to move; pinch, Control-scroll or plus and minus to zoom."
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} onPointerLeave={event => { if (!dragRef.current?.moved && !pinchRef.current) endDrag(event); }}
        onClickCapture={event => { if (suppressClick.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}
        onClick={event => { if (focused && !clearing && event.target instanceof Element && !event.target.closest(`[data-tile-control], [data-trail="true"]`)) { closeTrails([]); viewportRef.current?.focus({ preventScroll: true }); } }}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "+" || event.key === "=" || event.key === "-") { event.preventDefault(); zoomBy(event.key === "-" ? 1 / 1.2 : 1.2); return; }
          const moves: Record<string, [number, number]> = { ArrowLeft: [-180, 0], ArrowRight: [180, 0], ArrowUp: [0, -180], ArrowDown: [0, 180] };
          const move = moves[event.key];
          if (move) { event.preventDefault(); stopCameraAnimation(); const current = cameraRef.current; updateCamera({ ...current, x: current.x + move[0] / current.zoom, y: current.y + move[1] / current.zoom }); }
        }}>
        {loading && !playable.length && <span className="sr-only" role="status">Loading music</span>}
        {!loading && !playable.length && <div className={styles.message} role="status">{error ? "Unable to load music." : "No music available yet."}</div>}
        <div ref={worldRef} className={styles.world} data-focused={focused}>
        {trail.length > 0 && <svg className={styles.trailLines} aria-hidden="true">
          {trail.map(node => {
            const parent = node.parentKey ? trailByKey.get(node.parentKey) : undefined;
            return parent ? <line key={node.key} data-closing={closingKeys.has(node.key)} x1={parent.x + parent.size / 2} y1={parent.y + parent.size / 2} x2={node.x + node.size / 2} y2={node.y + node.size / 2} vectorEffect="non-scaling-stroke" /> : null;
          })}
        </svg>}
        <div className={styles.backgroundTiles} data-focused={focused}>
          {backgroundTiles.map(renderTile)}
        </div>
        {trailTiles.map(renderTile)}
        </div>
        <div className={styles.spatialControls} data-tile-control>
          {trail.length > 0 && <button type="button" className={styles.closeAllTrails} onClick={() => closeTrails([])} disabled={clearing}>Close all trails</button>}
          <div className={styles.zoomControls} role="group" aria-label="Explore zoom: Command or Control plus scroll to zoom">
            <span className={styles.zoomHint} aria-hidden="true">⌘ / Ctrl + scroll to zoom</span>
            <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / 1.25)} disabled={camera.zoom <= MIN_ZOOM}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
            <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.25)} disabled={camera.zoom >= MAX_ZOOM}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
          </div>
        </div>
        {trailMessage && <div className={styles.trailMessage} role="status" style={{ bottom: currentSong ? 140 : 72 }}>{trailMessage}<button type="button" data-tile-control aria-label="Dismiss message" onClick={() => setTrailMessage("")}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.25 2.25 7.5 7.5M9.75 2.25l-7.5 7.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" /></svg></button></div>}
      </div>
      </div>
      {playlistSong && <AddToPlaylistModal isOpen song={playlistSong} onClose={() => setPlaylistSong(null)} />}
    </main>
  );
}
