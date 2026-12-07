"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import Link from "next/link";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import { SharedWaveformCanvas } from "@filmwave/shared";
import AddToPlaylistModal from "@/components/AddToPlaylistModal";
import type { Song } from "@/lib/types";
import { useSongs } from "@/hooks/useSongs";
import DiscoverModeNav from "../DiscoverModeNav";
import styles from "../Explore.module.css";

import { gridGeometry, MIN_ZOOM, MAX_ZOOM, DETAIL_ZOOM, makeNeighbourhoods, visibleTiles, zoomAt, extendTrail, collapseBranch, type Camera, type Point, type SpatialTile, type TrailTile } from "./spatialLayout";

type ArtistPhoto = { id: string; hero_image_url?: string | null; profile_image_url?: string | null; hero_image_position_x?: number; hero_image_position_y?: number };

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
    {peaks.length ? <SharedWaveformCanvas peaks={peaks} progress={progress} onSeek={onSeek} ariaLabel={`Seek ${song.title}`} className={styles.tileWaveformTrack} canvasClassName={styles.tileWaveformCanvas} /> :
      <input type="range" min={0} max={1} step={.001} value={progress} aria-label={`Seek ${song.title}`} onChange={event => onSeek(Number(event.target.value))} />}
  </div>;
}

export default function ExploreExperience({ embedded = false }: { embedded?: boolean }) {
  const { songs, loading, error } = useSongs();
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();
  const [playlistSong, setPlaylistSong] = useState<Song | null>(null);
  const [hoveredTile, setHoveredTile] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Record<string, ArtistPhoto>>({});
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraFrame = useRef<number | null>(null);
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
  const grid = useMemo(() => {
    const geometry = gridGeometry(size.width);
    return embedded ? { size: geometry.size * .66, gap: geometry.gap * .66, pitch: geometry.pitch * .66 } : geometry;
  }, [size.width, embedded]);

  function updateCamera(next: Camera) {
    cameraRef.current = next;
    setCamera(next);
  }

  function stopCameraAnimation() {
    if (cameraFrame.current !== null) cancelAnimationFrame(cameraFrame.current);
    cameraFrame.current = null;
  }

  function animateCamera(next: Camera) {
    stopCameraAnimation();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { updateCamera(next); return; }
    const start = cameraRef.current;
    const started = performance.now();
    function frame(now: number) {
      const t = Math.min(1, (now - started) / 380);
      const progress = 1 - Math.pow(1 - t, 3);
      updateCamera({ x: start.x + (next.x - start.x) * progress, y: start.y + (next.y - start.y) * progress, zoom: start.zoom + (next.zoom - start.zoom) * progress });
      cameraFrame.current = t < 1 ? requestAnimationFrame(frame) : null;
    }
    cameraFrame.current = requestAnimationFrame(frame);
  }

  function zoomBy(factor: number) {
    const el = viewportRef.current;
    if (!el) return;
    animateCamera(zoomAt(cameraRef.current, cameraRef.current.zoom * factor, { x: el.clientWidth / 2, y: el.clientHeight / 2 }));
  }

  function focusPoint(point: Point, zoom: number) {
    const el = viewportRef.current;
    if (!el) return;
    animateCamera({ zoom, x: point.x - el.clientWidth / (2 * zoom), y: point.y - el.clientHeight / (2 * zoom) });
  }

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
    const el = viewportRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    const wheel = (event: WheelEvent) => {
      if (embedded && !event.ctrlKey && !event.metaKey) return;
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
  }, [embedded]);

  const focused = activeTrail.length > 0;
  const tiles = useMemo(() => {
    if ((!playable.length && !loading) || !size.width || !size.height) return [];
    return visibleTiles(camera, size.width, size.height, neighbourhoods, grid, 2);
  }, [camera, size, neighbourhoods, playable.length, loading, grid]);

  const trailByKey = useMemo(() => new Map(trail.map(tile => [tile.key, tile])), [trail]);
  const sourceKeys = new Set(activeTrail.map(tile => tile.sourceKey).filter(Boolean));
  const renderedTiles = [
    ...tiles.map(tile => ({ ...tile, trailNode: undefined as TrailTile | undefined })),
    ...trail.map(tile => ({ ...tile, trailNode: tile })),
  ];

  function findSimilar(tile: SpatialTile) {
    if (clearing) return;
    const source = trail.find(node => node.key === tile.key) ?? tile;
    const next = extendTrail(trail, source, playable, Infinity);
    if (next === trail) {
      setTrailMessage(trail.some(node => node.parentKey === source.key) ? "This song's trail is already open." : "No more matching tracks in this trail.");
      return;
    }
    const retainedKeys = new Set(trail.map(node => node.key));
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
      const zoom = Math.max(DETAIL_ZOOM + .05, Math.min(cameraRef.current.zoom, (el.clientWidth - 64) / (right - left), (el.clientHeight - (embedded ? 80 : currentSong ? 148 : 100)) / (bottom - top)));
      focusPoint({ x: (left + right) / 2, y: (top + bottom) / 2 }, zoom);
    }
  }

  function closeTrails(next: TrailTile[]) {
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
  }

  useEffect(() => {
    if (!focused || playlistSong || clearing) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (embedded && !viewportRef.current?.contains(document.activeElement)) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      closeTrails([]);
      viewportRef.current?.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [focused, playlistSong, clearing, trail, embedded]);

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

  const Root = embedded ? "section" : "main";
  return (
    <Root className={embedded ? styles.embedded : styles.page} aria-label={embedded ? "Explore music preview" : undefined}>
      {!embedded && <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />}
      <div className={styles.gridShell}>
      {!embedded && <DiscoverModeNav active="explore" />}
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
        <div className={styles.world} data-focused={focused} style={{ transform: `translate3d(${-camera.x * camera.zoom}px,${-camera.y * camera.zoom}px,0) scale(${camera.zoom})`, "--similar-control-scale": 1 / Math.min(1, camera.zoom) } as CSSProperties}>
        <div className={styles.worldBackground} aria-hidden="true" style={{ left: camera.x, top: camera.y, width: size.width / camera.zoom, height: size.height / camera.zoom }} />
        {trail.length > 0 && <svg className={styles.trailLines} aria-hidden="true">
          {trail.map(node => {
            const parent = node.parentKey ? trailByKey.get(node.parentKey) : undefined;
            return parent ? <line key={node.key} data-closing={closingKeys.has(node.key)} x1={parent.x + parent.size / 2} y1={parent.y + parent.size / 2} x2={node.x + node.size / 2} y2={node.y + node.size / 2} vectorEffect="non-scaling-stroke" /> : null;
          })}
        </svg>}
        {renderedTiles.map(({ key, song, x, y, size: tileSize, trailNode }) => {
          const backgroundTile = !trailNode;
          const hidden = backgroundTile && sourceKeys.has(key);
          const parent = trailNode?.parentKey ? trailByKey.get(trailNode.parentKey) : undefined;
          const tileStyle = { left: x, top: y, width: tileSize, height: tileSize, transform: "translate3d(0,0,0)", "--trail-from-x": parent ? `${parent.x + parent.size / 2 - x - tileSize / 2}px` : "0px", "--trail-from-y": parent ? `${parent.y + parent.size / 2 - y - tileSize / 2}px` : "0px" } as CSSProperties;
          if (!song) return <div key={key} aria-hidden="true" className={`${styles.tile} ${styles.skeletonTile}`} style={tileStyle} />;
          const artist = song.artistId ? photos[song.artistId] : undefined;
          const photo = artist?.hero_image_url || artist?.profile_image_url;
          const image = photo || song.coverArt;
          const active = currentSong?.id === song.id;
          const branchOpen = Boolean(trailNode && trail.some(node => node.parentKey === key));
          return (
            <article className={styles.tile} key={key} data-active={active} data-hidden={hidden} inert={(backgroundTile && focused) || hidden || closingKeys.has(key) || undefined} data-trail={Boolean(trailNode)} data-branch={Boolean(parent)} data-branch-open={branchOpen} data-closing={closingKeys.has(key)} onPointerEnter={() => setHoveredTile(key)} onPointerLeave={() => setHoveredTile(prev => prev === key ? null : prev)} onFocusCapture={() => setHoveredTile(key)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHoveredTile(prev => prev === key ? null : prev); }} style={tileStyle}>
              {image && <img src={image} alt="" draggable={false} loading="lazy" decoding="async" style={photo ? { objectPosition: `${artist?.hero_image_position_x ?? 50}% ${artist?.hero_image_position_y ?? 50}%` } : undefined} />}
              <div className={styles.tileShade} />
              <button className={styles.tilePlay} type="button" aria-label={`${active && isPlaying ? "Pause" : "Play"} ${song.title} by ${song.artist}`} onClick={() => { setQueue(playable); togglePlayPause(song); }}>
                <span className={styles.playGlyph}><PlaybackStateIcon playing={active && isPlaying} size={30} /></span>
              </button>
              <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileSimilar}`} aria-label={branchOpen ? `Close trail from ${song.title}` : `Find music similar to ${song.title}`} aria-expanded={branchOpen} title={branchOpen ? "Close trail" : "Find similar music"} disabled={clearing} onClick={() => branchOpen ? closeTrails(collapseBranch(trail, key)) : findSimilar({ key, song, x, y, size: tileSize })}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">{branchOpen ? <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/> : <><circle cx="8" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/><circle cx="16" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/></>}</svg>
              </button>
              <div className={styles.tileInfo}>
                <div className={styles.tileInfoHeader}>
                  <div className={styles.tileText}><span>{song.title}</span><span>{song.artist}</span></div>
                  <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileAdd}`} aria-label={`Add ${song.title} to playlist`} onClick={() => setPlaylistSong(song)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/></svg>
                  </button>
                </div>
                {(!focused || trailNode) && (hoveredTile === key || active) && <TileWaveform song={song} active={active} onSeek={progress => { setQueue(playable); seekTo(song, progress, active ? isPlaying : true); }} />}
              </div>
            </article>
          );
        })}
        </div>
        <div className={styles.spatialControls} data-tile-control>
          {trail.length > 0 && <button type="button" className={styles.closeAllTrails} onClick={() => closeTrails([])} disabled={clearing}>Close all trails</button>}
          <div className={styles.zoomControls} role="group" aria-label="Explore zoom: Command or Control plus scroll to zoom">
            <span className={styles.zoomHint} aria-hidden="true">⌘ / Ctrl + scroll to zoom</span>
            <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / 1.25)} disabled={camera.zoom <= MIN_ZOOM}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
            <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.25)} disabled={camera.zoom >= MAX_ZOOM}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
          </div>
        </div>
        {trailMessage && <div className={styles.trailMessage} role="status" style={{ bottom: embedded ? 72 : currentSong ? 140 : 72 }}>{trailMessage}<button type="button" data-tile-control aria-label="Dismiss message" onClick={() => setTrailMessage("")}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.25 2.25 7.5 7.5M9.75 2.25l-7.5 7.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" /></svg></button></div>}
      {embedded && <Link href="/discover/explore" className={styles.explorePortal} data-tile-control>Explore music <ArrowUpRightIcon size={18} strokeWidth={1.4} /></Link>}
      </div>
      </div>
      {playlistSong && <AddToPlaylistModal isOpen song={playlistSong} onClose={() => setPlaylistSong(null)} />}
    </Root>
  );
}
