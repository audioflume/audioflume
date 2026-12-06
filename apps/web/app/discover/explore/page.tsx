"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import { SharedWaveformCanvas } from "@filmwave/shared";
import AddToPlaylistModal from "@/components/AddToPlaylistModal";
import type { Song } from "@/lib/types";
import { useSongs } from "@/hooks/useSongs";
import DiscoverModeNav from "../DiscoverModeNav";
import styles from "../Explore.module.css";

type ArtistPhoto = { id: string; hero_image_url?: string | null; profile_image_url?: string | null; hero_image_position_x?: number; hero_image_position_y?: number };
const positiveMod = (n: number, m: number) => ((n % m) + m) % m;
function cellHash(x: number, y: number) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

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

export default function ExplorePage() {
  const { songs, loading, error } = useSongs();
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();
  const [playlistSong, setPlaylistSong] = useState<Song | null>(null);
  const [hoveredTile, setHoveredTile] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Record<string, ArtistPhoto>>({});
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const playable = useMemo(() => songs.filter(song => Boolean(song.audioUrl)), [songs]);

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
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1;
      setPosition(prev => ({ x: prev.x + (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * unit, y: prev.y + (event.shiftKey && !event.deltaX ? 0 : event.deltaY) * unit }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); el.removeEventListener("wheel", wheel); };
  }, []);

  const columns = Math.max(2, Math.round(size.width / 320));
  const gap = size.width < 650 ? 12 : 24;
  const width = Math.max(100, (size.width - (columns + 1) * gap) / columns);
  const pitchX = width + gap;
  const pitchY = width + gap;
  const tiles = useMemo(() => {
    if ((!playable.length && !loading) || !size.width || !size.height) return [];
    const result = [];
    const firstX = Math.floor(position.x / pitchX) - 1;
    const lastX = Math.ceil((position.x + size.width) / pitchX) + 1;
    for (let col = firstX; col <= lastX; col++) {
      const stagger = positiveMod(col, 3) * pitchY / 3;
      const firstRow = Math.floor((position.y - stagger) / pitchY) - 1;
      const lastRow = Math.ceil((position.y + size.height - stagger) / pitchY) + 1;
      for (let row = firstRow; row <= lastRow; row++) {
        const top = row * pitchY + stagger - position.y;
        result.push({ key: `${col}:${row}`, song: playable.length ? playable[cellHash(col, row) % playable.length] : null, left: col * pitchX + gap - position.x, top, height: width });
      }
    }
    return result;
  }, [playable, loading, size, position, pitchX, pitchY, width, gap]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || (event.target instanceof Element && event.target.closest('[data-tile-control]'))) return;
    suppressClick.current = false;
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>) {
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
    setPosition(prev => ({ x: prev.x - dx, y: prev.y - dy }));
  }
  function endDrag() { dragRef.current = null; }

  return (
    <main className={styles.page}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <div className={styles.gridShell}>
      <DiscoverModeNav active="explore" />
      <div ref={viewportRef} className={styles.viewport} tabIndex={0} role="region" aria-label="Explore songs. Scroll or drag in any direction; arrow keys move the grid."
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerLeave={() => { if (!dragRef.current?.moved) endDrag(); }}
        onClickCapture={event => { if (suppressClick.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return;
          const moves: Record<string, [number, number]> = { ArrowLeft: [-pitchX, 0], ArrowRight: [pitchX, 0], ArrowUp: [0, -pitchY], ArrowDown: [0, pitchY] };
          const move = moves[event.key];
          if (move) { event.preventDefault(); setPosition(prev => ({ x: prev.x + move[0], y: prev.y + move[1] })); }
        }}>
        {loading && !playable.length && <span className="sr-only" role="status">Loading music</span>}
        {!loading && !playable.length && <div className={styles.message} role="status">{error ? "Unable to load music." : "No music available yet."}</div>}
        {tiles.map(({ key, song, left, top, height }) => {
          if (!song) return <div key={key} aria-hidden="true" className={`${styles.tile} ${styles.skeletonTile}`} style={{ width, height, transform: `translate3d(${left}px,${top}px,0)` }} />;
          const artist = song.artistId ? photos[song.artistId] : undefined;
          const photo = artist?.hero_image_url || artist?.profile_image_url;
          const image = photo || song.coverArt;
          const active = currentSong?.id === song.id;
          return (
            <article className={styles.tile} key={key} data-active={active} onPointerEnter={() => setHoveredTile(key)} onPointerLeave={() => setHoveredTile(prev => prev === key ? null : prev)} onFocusCapture={() => setHoveredTile(key)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHoveredTile(prev => prev === key ? null : prev); }} style={{ width, height, transform: `translate3d(${left}px,${top}px,0)` }}>
              {image && <img src={image} alt="" draggable={false} decoding="async" style={photo ? { objectPosition: `${artist?.hero_image_position_x ?? 50}% ${artist?.hero_image_position_y ?? 50}%` } : undefined} />}
              <div className={styles.tileShade} />
              <button className={styles.tilePlay} type="button" aria-label={`${active && isPlaying ? "Pause" : "Play"} ${song.title} by ${song.artist}`} onClick={() => { setQueue(playable); togglePlayPause(song); }}>
                <span className={styles.playGlyph}><PlaybackStateIcon playing={active && isPlaying} size={30} /></span>
              </button>
              <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileSimilar}`} aria-label="Find similar" aria-disabled="true" title="Find similar for Audioflume tracks is not yet available">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="8" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/><circle cx="16" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.46}/></svg>
              </button>
              <div className={styles.tileInfo}>
                <div className={styles.tileInfoHeader}>
                  <div className={styles.tileText}><span>{song.artist}</span><span>{song.title}</span></div>
                  <button type="button" data-tile-control className={`${styles.tileAction} ${styles.tileAdd}`} aria-label={`Add ${song.title} to playlist`} onClick={() => setPlaylistSong(song)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.46} strokeLinecap="round"/></svg>
                  </button>
                </div>
                {(hoveredTile === key || active) && <TileWaveform song={song} active={active} onSeek={progress => { setQueue(playable); seekTo(song, progress, active ? isPlaying : true); }} />}
              </div>
            </article>
          );
        })}
      </div>
      </div>
      {playlistSong && <AddToPlaylistModal isOpen song={playlistSong} onClose={() => setPlaylistSong(null)} />}
    </main>
  );
}
