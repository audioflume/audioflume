"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer } from "@/context/PlayerContext";
import { useSongs } from "@/hooks/useSongs";
import styles from "../FallingExplore.module.css";
import { FALLING_LAYERS, visibleFallingTiles } from "./fallingLayout";

type ArtistPhoto = { id: string; hero_image_url?: string | null; profile_image_url?: string | null; hero_image_position_x?: number; hero_image_position_y?: number };

export default function FallingExplorePage() {
  const { songs, loading, error } = useSongs();
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const playable = useMemo(() => songs.filter(song => Boolean(song.audioUrl)), [songs]);
  const [photos, setPhotos] = useState<Record<string, ArtistPhoto>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [scroll, setScroll] = useState(0);
  const [extent, setExtent] = useState(6000);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/artists/directory", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data?.artists)) {
          setPhotos(Object.fromEntries((data.artists as ArtistPhoto[]).map(artist => [artist.id, artist])));
        }
      }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setReducedMotion(media.matches);
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    const update = () => {
      frame = 0;
      const top = el.scrollTop;
      setScroll(top);
      setExtent(prev => top + el.clientHeight + 2000 >= prev ? prev + 5000 : prev);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    motion();
    update();
    media.addEventListener("change", motion);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      media.removeEventListener("change", motion);
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const layers = useMemo(() => FALLING_LAYERS.map((_, i) => visibleFallingTiles(i, scroll, size.width, size.height, playable.length, reducedMotion)), [scroll, size, playable.length, reducedMotion]);

  return (
    <main className={styles.page}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <div ref={scroller} className={styles.scroll} role="region" aria-label="Falling songs. Scroll down to discover music." tabIndex={0}>
        <div style={{ height: Math.max(extent, size.height), "--stage-height": `${size.height}px` } as CSSProperties}>
          <div className={styles.stage}>
            <nav className={styles.nav} aria-label="Music discovery mode">
              <Link href="/discover">Discover</Link>
              <Link href="/discover/explore">Explore</Link>
              <Link href="/discover/falling" aria-current="page">Falling</Link>
            </nav>
            {!playable.length && <div className={styles.message} role="status">{loading ? "Loading music…" : error ? "Unable to load music." : "No music available yet."}</div>}
            {layers.map((tiles, index) => {
              const layer = FALLING_LAYERS[index];
              const offset = scroll * (reducedMotion ? 1 : layer.speed);
              return <div className={styles.layer} key={index}>
                {tiles.map(tile => {
                  const song = playable[tile.songIndex];
                  const artist = song.artistId ? photos[song.artistId] : undefined;
                  const photo = artist?.hero_image_url || artist?.profile_image_url;
                  const image = photo || song.coverArt;
                  const active = currentSong?.id === song.id;
                  return <article key={tile.key} className={styles.tile} data-active={active} style={{ left: tile.x, top: tile.y - offset, width: tile.size, height: tile.size, "--rotation": `${tile.rotation}deg`, "--drift": `${tile.drift}s`, "--depth-opacity": layer.opacity } as CSSProperties}>
                    <div className={styles.card}>
                      {image && <img className={styles.art} src={image} alt="" draggable={false} decoding="async" loading="lazy" style={photo ? { objectPosition: `${artist?.hero_image_position_x ?? 50}% ${artist?.hero_image_position_y ?? 50}%` } : undefined} />}
                      <button className={styles.play} type="button" aria-label={`${active && isPlaying ? "Pause" : "Play"} ${song.title} by ${song.artist}`} onClick={() => { setQueue(playable); togglePlayPause(song); }}>
                        <span className={styles.glyph}><PlaybackStateIcon playing={active && isPlaying} size={30} /></span>
                      </button>
                      <div className={styles.info}><span>{song.title}</span><span>{song.artist}</span></div>
                    </div>
                  </article>;
                })}
              </div>;
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
