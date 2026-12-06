"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SharedWaveformCanvas } from "@filmwave/shared";
import XIcon from "@/components/icons/XIcon";
import ShelfIndicatorNavigation from "@/components/ShelfIndicatorNavigation";
import CardMiniPlayer from "@/components/playlists/CardMiniPlayer";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import type { Song } from "@/lib/types";
import styles from "./Discover3.module.css";

type Artist = {
  id: string;
  name: string;
  slug: string;
  designation: string | null;
  hero_image_url: string | null;
  profile_image_url?: string | null;
  hero_image_position_x: number;
  hero_image_position_y: number;
  genres?: string[];
  songs: Song[];
};

function PreviewWaveform({ song, onSeek }: { song: Song; onSeek: (progress: number) => void }) {
  const { currentTime, duration } = usePlayerProgress();
  const peaks = useMemo(() => {
    try {
      const values: unknown = JSON.parse(song.waveformPeaks);
      return Array.isArray(values) ? values.filter((value): value is number => typeof value === "number" && Number.isFinite(value)) : [];
    } catch {
      return [];
    }
  }, [song.waveformPeaks]);
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  return (
    <div className={styles.editorialWaveform}>
      {peaks.length ? <SharedWaveformCanvas peaks={peaks} progress={progress} onSeek={onSeek} ariaLabel={`Seek ${song.title}`} className={styles.editorialWaveformTrack} canvasClassName={styles.editorialWaveformCanvas} /> :
        <input type="range" min={0} max={1} step={.001} value={progress} aria-label={`Seek ${song.title}`} onChange={(event) => onSeek(Number(event.target.value))} />}
    </div>
  );
}

function previewDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function DiscoverArtistCardContents({ artist, index, featured, previewOpen, onOpen, onClose, player, splitPreview = false }: { artist: Artist; index: number; featured: boolean; previewOpen: boolean; splitPreview?: boolean; onOpen: () => void; onClose: () => void; player: Pick<ReturnType<typeof usePlayer>, "currentSong" | "isPlaying" | "setQueue" | "togglePlayPause" | "seekTo"> }) {
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = player;
  const playable = (artist.songs || []).filter((song) => Boolean(song.audioUrl));
  const playing = isPlaying && playable.some((song) => song.id === currentSong?.id);
  const genres = Array.from(new Set(artist.genres?.length ? artist.genres : playable.flatMap((song) => song.genres || []))).slice(0, 3);
  const founding = featured || /founding/i.test(artist.designation || "") || artist.name.trim().toLowerCase() === "judah earl";
  return (
    <>
      <img className={styles.artistImage} src={artist.hero_image_url || artist.profile_image_url || ""} alt="" draggable={false} loading={index < 3 ? "eager" : "lazy"} style={{ objectPosition: `${artist.hero_image_position_x ?? 50}% ${artist.hero_image_position_y ?? 50}%` }} />
      <div className={styles.artistShade} />
      {previewOpen ? splitPreview ? (
        <div className={styles.editorialPreview}>
          <div className={styles.editorialPhoto}>
            <img src={artist.hero_image_url || artist.profile_image_url || ""} alt="" draggable={false} style={{ objectPosition: `${artist.hero_image_position_x ?? 50}% ${artist.hero_image_position_y ?? 50}%` }} />
          </div>
          <div className={styles.editorialIdentity}>
            <span>{artist.name}</span>
            <span>{artist.designation || "Musician / Composer"}</span>
            <Link href={`/artists/${artist.slug}`}>Explore artist ↗</Link>
          </div>
          <div className={styles.editorialTracks}>
            <div className={styles.editorialTracksHeader}>
              <span>Selected tracks</span>
              <button type="button" aria-label={`Close ${artist.name} song preview`} onClick={onClose}><XIcon size={18} strokeWidth={1.4} /></button>
            </div>
            <div className={styles.editorialTrackList}>
              {playable.map((song, songIndex) => {
                const active = currentSong?.id === song.id;
                return (
                  <div key={song.id} className={styles.editorialTrack} style={{ animationDelay: `${Math.min(songIndex, 5) * 45 + 80}ms` }}>
                    <button type="button" className={styles.editorialTrackButton} aria-label={`${active && isPlaying ? "Pause" : "Play"} ${song.title}`} onClick={() => { setQueue(playable); togglePlayPause(song); }}>
                      <span className={styles.editorialTrackArt}>{song.coverArt && <img src={song.coverArt} alt="" draggable={false} />}</span>
                      <span className={styles.editorialTrackTitle}>{song.title}</span>
                      <span className={styles.editorialTrackDuration}>{previewDuration(song.duration)}</span>
                      <PlaybackStateIcon playing={active && isPlaying} size={15} />
                    </button>
                    {active && <PreviewWaveform song={song} onSeek={(progress) => seekTo(song, progress, isPlaying)} />}
                  </div>
                );
              })}
            </div>
            <Link className={styles.editorialAllTracks} href={`/artists/${artist.slug}`}>Explore all music ↗</Link>
          </div>
        </div>
      ) : (
        <CardMiniPlayer wideHero={featured} artistName={artist.name} trackCount={playable.length} songs={playable} currentSongId={currentSong?.id} isPlaying={isPlaying}
          onPlay={(song) => { setQueue(playable); togglePlayPause(song); }}
          onSeek={(song, progress) => seekTo(song, progress, Boolean(isPlaying && currentSong?.id === song.id))}
          onClose={onClose} />
      ) : (
        <>
          <Link href={`/artists/${artist.slug}`} className={styles.artistLink} aria-label={`View ${artist.name}`} />
          {featured && genres.length ? <div className={styles.genres}>{genres.map((genre) => <Link key={genre} href={`/music?genre=${encodeURIComponent(genre)}`}>{genre}</Link>)}</div> : null}
          {founding ? <img className={styles.mark} src="/founding-artist-mark.svg" alt="Founding Artist" /> : null}
          <div className={styles.identity}>
            <span>{artist.name}</span>
            <span>{artist.designation || "Musician / Composer"}</span>
          </div>
          <button className={styles.artistPlay} type="button" disabled={!playable.length} aria-label={`Preview music by ${artist.name}`} onClick={onOpen}>
            <PlaybackStateIcon playing={playing} size={17} hoverIcon="list" />
          </button>
        </>
      )}
    </>
  );
}

export default function Discover3ArtistShelves({ featured = false, source, sideArrows = true, fullWidthScrollbar = false, splitPreview = false }: { featured?: boolean; source?: { artists: Artist[]; loading: boolean }; sideArrows?: boolean; fullWidthScrollbar?: boolean; splitPreview?: boolean }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cancelScrollRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelScrollRef.current?.(), []);
  const [fetchedArtists, setArtists] = useState<Artist[]>([]);
  const [fetchLoading, setLoading] = useState(true);
  const artists = source?.artists ?? fetchedArtists;
  const loading = source?.loading ?? fetchLoading;
  const hasSource = source !== undefined;
  const [preview, setPreview] = useState<string | null>(null);
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();

  useEffect(() => {
    const close = () => setPreview(null);
    window.addEventListener("audioflume:discover3-preview-open", close);
    return () => window.removeEventListener("audioflume:discover3-preview-open", close);
  }, []);

  useEffect(() => {
    if (hasSource) return;
    const controller = new AbortController();
    fetch(featured ? "/api/discover-featured-artists" : "/api/artists/directory", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load artists");
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const available: Artist[] = Array.isArray(data?.artists) ? data.artists : [];
        setArtists(available.filter((artist) => artist.hero_image_url || artist.profile_image_url).slice(0, featured ? 8 : 12));
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [featured, hasSource]);

  function moveShelf(direction: number) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const first = scroller.children[0];
    const second = scroller.children[1];
    if (!first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    if (hasSource) {
      scroller.scrollBy({ left: direction * step, behavior: "smooth" });
      return;
    }

    cancelScrollRef.current?.();
    const start = scroller.scrollLeft;
    const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const bounds = scroller.getBoundingClientRect();
    const targets = [0, max];
    for (const child of Array.from(scroller.children).slice(1, -1)) {
      const card = child.getBoundingClientRect();
      const marginEnd = parseFloat(getComputedStyle(child).scrollMarginInlineEnd) || 0;
      targets.push(Math.max(0, Math.min(max, start + card.left - bounds.left + (card.width + marginEnd - scroller.clientWidth) / 2)));
    }
    targets.sort((a, b) => a - b);
    const target = direction > 0
      ? targets.find((position) => position > start + 2) ?? max
      : targets.slice().reverse().find((position) => position < start - 2) ?? 0;
    if (Math.abs(target - start) < 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      scroller.scrollTo({ left: target, behavior: "instant" });
      return;
    }

    const previousSnap = scroller.style.scrollSnapType;
    const previousBehavior = scroller.style.scrollBehavior;
    scroller.style.scrollSnapType = "none";
    scroller.style.scrollBehavior = "auto";
    let frame = 0;
    const started = performance.now();
    const duration = 520;
    const cancel = () => {
      cancelAnimationFrame(frame);
      scroller.style.scrollSnapType = previousSnap;
      scroller.style.scrollBehavior = previousBehavior;
      scroller.removeEventListener("wheel", cancel);
      scroller.removeEventListener("pointerdown", cancel);
      scroller.removeEventListener("keydown", cancel);
      window.removeEventListener("resize", cancel);
      cancelScrollRef.current = null;
    };
    cancelScrollRef.current = cancel;
    scroller.addEventListener("wheel", cancel, { passive: true });
    scroller.addEventListener("pointerdown", cancel);
    scroller.addEventListener("keydown", cancel);
    window.addEventListener("resize", cancel);
    const animate = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const eased = t * t * (3 - 2 * t);
      scroller.scrollLeft = start + (target - start) * eased;
      if (t < 1) frame = requestAnimationFrame(animate);
      else cancel();
    };
    frame = requestAnimationFrame(animate);
  }

  return (
    <section className={featured ? styles.featured : styles.watching} aria-label={featured ? "Founding artists" : "Artists we're watching"}>
      <div className={styles.artistScroller} ref={scrollerRef} tabIndex={0} aria-label="Scroll through artists">
        {loading ? Array.from({ length: featured ? 2 : 3 }, (_, index) => <article className={styles.artistCard} key={index} aria-hidden="true" />) :
          artists.map((artist, index) => {
            return (
              <article className={styles.artistCard} key={artist.id}>
                <DiscoverArtistCardContents artist={artist} index={index} featured={featured} splitPreview={splitPreview} previewOpen={preview === artist.id}
                  onOpen={() => { window.dispatchEvent(new Event("audioflume:discover3-preview-open")); setPreview(artist.id); }}
                  onClose={() => setPreview(null)} player={{ currentSong, isPlaying, setQueue, togglePlayPause, seekTo }} />
              </article>
            );
          })}
      </div>
      {!loading && artists.length > 1 ? sideArrows ? (
        <ShelfIndicatorNavigation
          label={featured ? "founding artists" : "artists we're watching"}
          scrollerRef={scrollerRef}
          itemCount={artists.length}
          onPrev={() => moveShelf(-1)}
          onNext={() => moveShelf(1)}
          sideArrows
        />
      ) : (
        <div className={styles.shelfNavigation}>
          <ShelfIndicatorNavigation
            label={featured ? "founding artists" : "artists we're watching"}
            scrollerRef={scrollerRef}
            itemCount={artists.length}
            onPrev={() => moveShelf(-1)}
            onNext={() => moveShelf(1)}
            progressScrollbar
            onProgressPointerDown={() => cancelScrollRef.current?.()}
          />
        </div>
      ) : null}
      {!loading && artists.length > 1 && sideArrows && fullWidthScrollbar ? (
        <div className={styles.fullWidthShelfNavigation}>
          <ShelfIndicatorNavigation
            label={featured ? "founding artists" : "artists we're watching"}
            scrollerRef={scrollerRef}
            itemCount={artists.length}
            onPrev={() => moveShelf(-1)}
            onNext={() => moveShelf(1)}
            sideArrows={false}
            fullWidthScrollbar
            progressScrollbar
            onProgressPointerDown={() => cancelScrollRef.current?.()}
          />
        </div>
      ) : null}
    </section>
  );
}
