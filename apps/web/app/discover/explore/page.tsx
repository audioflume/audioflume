"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer } from "@/context/PlayerContext";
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

export default function ExplorePage() {
  const { songs, loading, error } = useSongs();
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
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

  const columns = Math.max(2, Math.round(size.width / 260));
  const gap = size.width < 650 ? 12 : 24;
  const width = Math.max(100, (size.width - (columns + 1) * gap) / columns);
  const pitchX = width + gap;
  const unitHeight = width * 1.12;
  const pitchY = unitHeight + gap;
  const tiles = useMemo(() => {
    if (!playable.length || !size.width || !size.height) return [];
    const result = [];
    const firstX = Math.floor(position.x / pitchX) - 1;
    const lastX = Math.ceil((position.x + size.width) / pitchX) + 1;
    for (let col = firstX; col <= lastX; col++) {
      const stagger = positiveMod(col, 3) * pitchY / 3;
      const firstPair = Math.floor((position.y - stagger) / (pitchY * 2)) - 1;
      const lastPair = Math.ceil((position.y + size.height - stagger) / (pitchY * 2)) + 1;
      for (let pair = firstPair; pair <= lastPair; pair++) {
        const tallerFirst = positiveMod(col + pair, 2) === 0;
        const firstHeight = unitHeight * (tallerFirst ? 1.15 : .85);
        for (let half = 0; half < 2; half++) {
          const row = pair * 2 + half;
          const height = half === 0 ? firstHeight : unitHeight * 2 - firstHeight;
          const top = pair * pitchY * 2 + stagger + (half ? firstHeight + gap : 0) - position.y;
          if (top + height < -pitchY || top > size.height + pitchY) continue;
          result.push({ key: `${col}:${row}`, song: playable[cellHash(col, row) % playable.length], left: col * pitchX + gap - position.x, top, height });
        }
      }
    }
    return result;
  }, [playable, size, position, pitchX, pitchY, unitHeight, gap]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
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
        {!playable.length && <div className={styles.message} role="status">{loading ? "Loading music…" : error ? "Unable to load music." : "No music available yet."}</div>}
        {tiles.map(({ key, song, left, top, height }) => {
          const artist = song.artistId ? photos[song.artistId] : undefined;
          const photo = artist?.hero_image_url || artist?.profile_image_url;
          const image = photo || song.coverArt;
          const active = currentSong?.id === song.id;
          return (
            <article className={styles.tile} key={key} data-active={active} style={{ width, height, transform: `translate3d(${left}px,${top}px,0)` }}>
              {image && <img src={image} alt="" draggable={false} decoding="async" style={photo ? { objectPosition: `${artist?.hero_image_position_x ?? 50}% ${artist?.hero_image_position_y ?? 50}%` } : undefined} />}
              <div className={styles.tileShade} />
              <button className={styles.tilePlay} type="button" aria-label={`${active && isPlaying ? "Pause" : "Play"} ${song.title} by ${song.artist}`} onClick={() => { setQueue(playable); togglePlayPause(song); }}>
                <span className={styles.playGlyph}><PlaybackStateIcon playing={active && isPlaying} size={30} /></span>
              </button>
              <div className={styles.tileInfo}><span>{song.artist}</span><span>{song.title}</span></div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
