"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import { SharedWaveformCanvas } from "@filmwave/shared";
import AddToPlaylistModal from "@/components/AddToPlaylistModal";
import AddToProjectModal from "@/components/AddToProjectModal";
import FolderIcon from "@/components/icons/FolderIcon";
import type { Song } from "@/lib/types";
import { useSongs } from "@/hooks/useSongs";
import DiscoverModeNav from "../DiscoverModeNav";
import styles from "../Explore.module.css";

import { gridGeometry, MIN_ZOOM, MAX_ZOOM, DETAIL_ZOOM, makeNeighbourhoods, createTrailSimilarity, visibleMasonryTiles, zoomAt, extendTrail, collapseBranch, type Camera, type Point, type SpatialTile, type TrailTile } from "./spatialLayout";

// Keep the Explore world for this browser document only. A refresh or new tab
// creates a new document; client-side navigation retains the same world.
let exploreSession: {
  seed: number;
  camera: Camera;
} | null = null;

const tileHeightRatio = () => 1;
const TILE_WAVEFORM_OPTIONS = { barWidth: 1, barGap: 1.5 };

function TileWaveform({ song, active, onSeek }: { song: Song; active: boolean; onSeek: (progress: number) => void }) {
  const { currentTime, duration } = usePlayerProgress();
  const peaks = useMemo(() => {
    try {
      const values: unknown = JSON.parse(song.waveformPeaks);
      return Array.isArray(values) ? values.filter((value): value is number => typeof value === "number" && Number.isFinite(value)) : [];
    } catch { return []; }
  }, [song.waveformPeaks]);
  const progress = active && duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  return <div className={styles.tileWaveform} data-tile-control>
    {peaks.length ? <SharedWaveformCanvas peaks={peaks} options={TILE_WAVEFORM_OPTIONS} progress={progress} onSeek={onSeek} ariaLabel={`Seek ${song.title}`} className={styles.tileWaveformTrack} canvasClassName={styles.tileWaveformCanvas} /> :
      <input type="range" min={0} max={1} step={.001} value={progress} aria-label={`Seek ${song.title}`} onChange={event => onSeek(Number(event.target.value))} />}
  </div>;
}

type ExploreTileProps = {
  tileKey: string; song: Song; x: number; y: number; tileSize: number;
  backgroundTile: boolean; focused: boolean; hidden: boolean; closing: boolean;
  branch: boolean; branchOpen: boolean; fromX: string; fromY: string;
  active: boolean; isPlaying: boolean; hovered: boolean; clearing: boolean; addModalOpen: boolean;
  onHover: React.Dispatch<React.SetStateAction<string | null>>;
  onPlay: (song: Song) => void;
  onTrail: (tile: SpatialTile, branchOpen: boolean) => void;
  onPlaylist: (song: Song) => void;
  onProject: (song: Song) => void;
  onSeek: (song: Song, progress: number, play: boolean) => void;
};

const ExploreTile = memo(function ExploreTile({
  tileKey: key, song, x, y, tileSize, backgroundTile, focused, hidden, closing,
  branch, branchOpen, fromX, fromY, active, isPlaying,
  hovered, clearing, addModalOpen, onHover, onPlay, onTrail, onPlaylist, onProject, onSeek,
}: ExploreTileProps) {
  const waveformVisible = (!focused || !backgroundTile) && (hovered || active);
  const [retainWaveform, setRetainWaveform] = useState(waveformVisible);
  useEffect(() => {
    if (waveformVisible) {
      setRetainWaveform(true);
      return;
    }
    if (!retainWaveform) return;
    const timer = window.setTimeout(() => setRetainWaveform(false), 240);
    return () => window.clearTimeout(timer);
  }, [waveformVisible, retainWaveform]);

  return (
    <article className={`${styles.tile} ${styles.songCarouselTile}`} data-audio-preload-source={song.playbackUrl || undefined} data-active={active} data-hidden={hidden} inert={(backgroundTile && focused) || hidden || closing || undefined} data-trail={!backgroundTile} data-branch={branch} data-branch-open={branchOpen} data-closing={closing} onPointerEnter={() => onHover(key)} onPointerLeave={() => onHover(prev => prev === key ? null : prev)} onFocusCapture={() => onHover(key)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) onHover(prev => prev === key ? null : prev); }} style={{ left: x, top: y, width: tileSize, height: tileSize, transform: backgroundTile ? undefined : "translate3d(0,0,0)", "--explore-tile-size": `${tileSize}px`, "--trail-from-x": fromX, "--trail-from-y": fromY } as CSSProperties}>
      {song.coverArt && <img src={song.coverArt} alt="" draggable={false} loading={backgroundTile ? "lazy" : "eager"} decoding="async" />}
      <div className={styles.tileShade} />
      <button className={styles.tilePlay} type="button" tabIndex={-1} aria-label={`${isPlaying ? "Pause" : "Play"} ${song.title}`} onClick={() => onPlay(song)} />
      <button className={styles.songArtworkPlay} type="button" data-tile-control aria-label={`${isPlaying ? "Pause" : "Play"} ${song.title}`} onClick={() => onPlay(song)}><PlaybackStateIcon playing={isPlaying} size={17} /></button>
      <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileSimilar}`} aria-label={branchOpen ? `Close trail from ${song.title}` : `Find music similar to ${song.title}`} aria-expanded={branchOpen} title={branchOpen ? "Close trail" : "Find similar music"} disabled={clearing} onClick={() => onTrail({ key, song, x, y, size: tileSize }, branchOpen)}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">{branchOpen ? <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/> : <><circle cx="8" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/><circle cx="16" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/></>}</svg>
      </button>
      <div className={styles.tileInfo}>
        <div className={styles.tileInfoHeader}>
          <div className={styles.tileText}><span>{song.title}</span><span>{song.artist}</span></div>
          <div className={styles.tileAddActions} data-tile-control data-modal-open={addModalOpen}>
            <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileAdd}`} aria-label={`Add ${song.title} to playlist`} title="Add to playlist" onClick={(event) => { if (event.detail > 0) event.currentTarget.blur(); onPlaylist(song); }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/></svg>
            </button>
            <div className={styles.tileProjectReveal}>
              <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileProject}`} aria-label={`Add ${song.title} to project`} title="Add to project" onClick={(event) => { if (event.detail > 0) event.currentTarget.blur(); onProject(song); }}>
                <FolderIcon size={18} strokeWidth={1.22} />
              </button>
            </div>
          </div>
        </div>
        <div className={styles.tileWaveformReveal} data-visible={waveformVisible} inert={!waveformVisible || undefined}>
          {(waveformVisible || retainWaveform) && <TileWaveform song={song} active={active} onSeek={progress => onSeek(song, progress, active ? isPlaying : true)} />}
        </div>
      </div>
    </article>
  );
});


export default function ExplorePage() {
  const { songs, loading, error } = useSongs();
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();
  const [playlistSong, setPlaylistSong] = useState<Song | null>(null);
  const [projectSong, setProjectSong] = useState<Song | null>(null);
  const [hoveredTile, setHoveredTile] = useState<string | null>(null);
  const [sessionSeed, setSessionSeed] = useState<number | null>(null);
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
  const neighbourhoods = useMemo(() => makeNeighbourhoods(playable), [playable]);
  const trailSimilarity = useMemo(() => createTrailSimilarity(playable), [playable]);
  const grid = useMemo(() => gridGeometry(size.width), [size.width]);
  const paintCamera = useCallback((next: Camera) => {
    const world = worldRef.current;
    if (world) {
      world.style.transform = `translate3d(${-next.x * next.zoom}px,${-next.y * next.zoom}px,0) scale(${next.zoom})`;
      world.style.setProperty("--similar-control-scale", String(1 / Math.min(1, next.zoom)));
    }
  }, []);

  const updateCamera = useCallback((next: Camera, force = false) => {
    cameraRef.current = next;
    if (exploreSession) exploreSession.camera = next;
    paintCamera(next);
    const { width, height, pitch } = viewGeometry.current;
    // Base-pitch camera updates are conservative; masonry tiles have two pitches of overscan.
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
    const session = exploreSession ??= {
      seed: Math.floor(Math.random() * 0x100000000),
      camera: { x: 0, y: 0, zoom: 1 },
    };
    cameraRef.current = session.camera;
    setCamera(session.camera);
    setSessionSeed(session.seed);
  }, []);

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
    if (sessionSeed === null || (!playable.length && !loading) || !size.width || !size.height) return [];
    return visibleMasonryTiles(camera, size.width, size.height, neighbourhoods, grid, tileHeightRatio, 2, sessionSeed);
  }, [camera, size, neighbourhoods, playable.length, loading, grid, sessionSeed]);

  const trailByKey = useMemo(() => new Map(trail.map(tile => [tile.key, tile])), [trail]);
  const sourceKeys = new Set(activeTrail.map(tile => tile.sourceKey).filter(Boolean));
  const backgroundTiles = useMemo(() => tiles.map(tile => ({ ...tile, trailNode: undefined as TrailTile | undefined })), [tiles]);
  const trailTiles = useMemo(() => trail.map(tile => ({ ...tile, trailNode: tile })), [trail]);

  const warmTrailArtwork = useCallback((nodes: TrailTile[]) => {
    const cache = warmedArtwork.current;
    for (const node of nodes) {
      const url = node.song.coverArt;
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
  }, []);

  useEffect(() => {
    if (sessionSeed === null || initialWarmupDone.current || !playable.length || !size.width || !size.height || focused) return;
    // Predict a few initial branches only after the visible grid has painted.
    const visible = visibleMasonryTiles(cameraRef.current, size.width, size.height, neighbourhoods, grid, tileHeightRatio, 0, sessionSeed);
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
  }, [playable, size.width, size.height, focused, neighbourhoods, grid, sessionSeed, trailSimilarity, warmTrailArtwork]);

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
  const onSeek = useCallback((song: Song, progress: number, play: boolean) => { setQueue(playable); seekTo(song, progress, play); }, [setQueue, playable, seekTo]);
  const onTrail = useCallback((tile: SpatialTile, branchOpen: boolean) => {
    if (branchOpen) closeTrails(collapseBranch(trail, tile.key));
    else findSimilar(tile);
  }, [closeTrails, trail, findSimilar]);

  useEffect(() => {
    if (!focused || playlistSong || projectSong || clearing) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      closeTrails([]);
      viewportRef.current?.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [focused, playlistSong, projectSong, clearing, closeTrails]);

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

  const renderTile = ({ key, song, x, y, size: tileSize, height: tileHeight = tileSize, trailNode }: SpatialTile & { height?: number; trailNode?: TrailTile }) => {
          const backgroundTile = !trailNode;
          const hidden = backgroundTile && sourceKeys.has(key);
          const parent = trailNode?.parentKey ? trailByKey.get(trailNode.parentKey) : undefined;
          const tileStyle = { left: x, top: y, width: tileSize, height: tileHeight, "--explore-tile-size": `${tileSize}px`, transform: backgroundTile ? undefined : "translate3d(0,0,0)", "--trail-from-x": parent ? `${parent.x + parent.size / 2 - x - tileSize / 2}px` : "0px", "--trail-from-y": parent ? `${parent.y + parent.size / 2 - y - tileSize / 2}px` : "0px" } as CSSProperties;
          if (!song) return <div key={key} aria-hidden="true" className={`${styles.tile} ${styles.skeletonTile}`} style={tileStyle} />;
          const active = currentSong?.id === song.id;
          const branchOpen = Boolean(trailNode && trail.some(node => node.parentKey === key));
          return <ExploreTile key={key} tileKey={key} song={song} x={x} y={y} tileSize={tileSize}
            backgroundTile={backgroundTile} focused={focused} hidden={hidden} closing={closingKeys.has(key)}
            branch={Boolean(parent)} branchOpen={branchOpen}
            fromX={String(tileStyle["--trail-from-x" as keyof CSSProperties])} fromY={String(tileStyle["--trail-from-y" as keyof CSSProperties])}
            active={active} isPlaying={active && isPlaying} hovered={hoveredTile === key}
            clearing={clearing} addModalOpen={playlistSong?.id === song.id || projectSong?.id === song.id} onHover={setHoveredTile}
            onPlay={onPlay} onTrail={onTrail} onPlaylist={setPlaylistSong} onProject={setProjectSong} onSeek={onSeek} />;
  };

  return (
    <main className={styles.page}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <div className={styles.gridShell}>
      <DiscoverModeNav active="explore" />
      <div ref={viewportRef} className={styles.viewport} tabIndex={0} role="region" aria-label="Explore songs. Drag or scroll to move; pinch, Control-scroll or plus and minus to zoom."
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
      {projectSong && <AddToProjectModal isOpen song={projectSong} onClose={() => setProjectSong(null)} />}
    </main>
  );
}
