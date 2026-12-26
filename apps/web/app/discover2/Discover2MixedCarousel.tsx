"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import ShelfIndicatorNavigation from "@/components/ShelfIndicatorNavigation";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import type { Song } from "@/lib/types";
import { buildWaveformBars, parseWaveformPeaks } from "@filmwave/shared";
import skeletonStyles from "@/components/FrontendSkeleton.module.css";
import styles from "./Discover2MixedCarousel.module.css";
import discover3Styles from "../discover3/Discover3MixedCarousel.module.css";

type Artist = {
  id: string;
  name: string;
  slug: string;
  designation: string | null;
  hero_image_url: string | null;
  profile_image_url: string | null;
  hero_image_position_x: number;
  hero_image_position_y: number;
  track_count: number;
  created_at?: string | null;
};
type Playlist = { id: number; name: string; song_count: number; songs: Song[]; created_at?: string | null };
type Item = { kind: "artist"; data: Artist } | { kind: "playlist"; data: Playlist } | { kind: "song"; data: Song };

function addedAt(value?: string | null) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : 0;
}

function itemAddedAt(item: Item) {
  return addedAt(item.kind === "song" ? item.data.createdAt : item.data.created_at);
}

function SeekableCarouselWaveform({ song, bars, active, onSeek }: { song: Song; bars: number[]; active: boolean; onSeek: (progress: number) => void }) {
  const { currentTime, duration } = usePlayerProgress();
  const clipId = useId();
  const progress = active && duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const rectangles = useMemo(() => bars.map((height, barIndex) => (
    <rect key={barIndex} x={barIndex * 2.5} y={(24 - height) / 2} width={1} height={height} />
  )), [bars]);
  return (
    <svg
      className={discover3Styles.songWaveform}
      viewBox="0 0 160 24"
      preserveAspectRatio="none"
      fill="currentColor"
      role="slider"
      tabIndex={0}
      aria-label={`Seek ${song.title}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      onClick={(event) => {
        event.stopPropagation();
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width) onSeek(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
      }}
      onKeyDown={(event) => {
        let next: number;
        switch (event.key) {
          case "ArrowLeft":
          case "ArrowDown": next = progress - .05; break;
          case "ArrowRight":
          case "ArrowUp": next = progress + .05; break;
          case "Home": next = 0; break;
          case "End": next = 1; break;
          default: return;
        }
        event.preventDefault();
        event.stopPropagation();
        onSeek(Math.min(1, Math.max(0, next)));
      }}
    >
      <rect width={160} height={24} fill="transparent" pointerEvents="all" />
      {rectangles}
      {active && (
        <>
          <defs><clipPath id={clipId}><rect width={160 * progress} height={24} /></clipPath></defs>
          <g clipPath={`url(#${clipId})`} fill="#fff">{rectangles}</g>
        </>
      )}
    </svg>
  );
}

export default function Discover2MixedCarousel({ songs, variant = "discover2", sideArrows = true, fullWidthScrollbar = false, newestFirst = false, songsLoading = false }: { songs: Song[]; variant?: "discover2" | "discover3"; sideArrows?: boolean; fullWidthScrollbar?: boolean; newestFirst?: boolean; songsLoading?: boolean }) {
  const carouselStyles = variant === "discover3" ? discover3Styles : styles;
  const artistLimit = variant === "discover3" ? 12 : 6;
  const playlistLimit = variant === "discover3" ? 10 : 3;
  const songLimit = variant === "discover3" ? 12 : 5;
  const [artists, setArtists] = useState<Artist[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const scrollbarDragging = useRef(false);
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();

  useEffect(() => {
    const controller = new AbortController();
    const get = async (url: string) => {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("Unable to load carousel content");
      return response.json();
    };
    const artistRequest = get("/api/artists/directory").then((data) => {
      if (!controller.signal.aborted && Array.isArray(data?.artists)) {
        const available: Artist[] = data.artists.filter((artist: Artist) => artist.hero_image_url || artist.profile_image_url);
        if (newestFirst) {
          setArtists(available.sort((a, b) => addedAt(b.created_at) - addedAt(a.created_at)).slice(0, artistLimit));
          return;
        }
        const judah = available.find((artist) => artist.name.toLowerCase() === "judah earl");
        const others = available.filter((artist) => artist !== judah);
        setArtists(judah ? [...others.slice(0, 1), judah, ...others.slice(1, artistLimit - 1)] : available.slice(0, artistLimit));
      }
    });
    const playlistRequest = get("/api/curated-playlists").then(async (data) => {
      if (!Array.isArray(data)) return;
      const preferred = data.find((playlist) => /emotive.*cinematic/i.test(playlist.name));
      const selected = (newestFirst
        ? [...data].sort((a, b) => addedAt(b.created_at) - addedAt(a.created_at))
        : preferred ? [preferred, ...data.filter((playlist) => playlist.id !== preferred.id)] : data).slice(0, playlistLimit);
      const entries = await Promise.all(selected.map(async (playlist) => {
        try {
          const tracks = await get("/api/curated-playlists/" + encodeURIComponent(String(playlist.id)) + "/songs");
          return { ...playlist, songs: Array.isArray(tracks) ? tracks : [] } as Playlist;
        } catch { return null; }
      }));
      if (!controller.signal.aborted) setPlaylists(entries.filter((entry): entry is Playlist => entry !== null));
    });
    void Promise.allSettled([artistRequest, playlistRequest]).then(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [artistLimit, playlistLimit, newestFirst]);

  const playable = useMemo(() => {
    const available = songs.filter((song) => song.audioUrl && song.coverArt);
    if (newestFirst) return available.sort((a, b) => addedAt(b.createdAt) - addedAt(a.createdAt)).slice(0, songLimit);
    const preferred = available.find((song) => song.title.toLowerCase() === "the final crossing");
    return (preferred ? [preferred, ...available.filter((song) => song.id !== preferred.id)] : available).slice(0, songLimit);
  }, [songs, songLimit, newestFirst]);
  const waveformBars = useMemo(() => new Map(playable.map((song) => [
    song.id,
    buildWaveformBars(parseWaveformPeaks(song.waveformPeaks), 160, { barWidth: 1, barGap: 1.5, minBarHeight: 1, maxBarHeight: 24 }),
  ])), [playable]);
  const items = useMemo(() => {
    const result: Item[] = [];
    if (artists[0]) result.push({ kind: "artist", data: artists[0] });
    for (let index = 0; index < Math.max(artists.length - 1, playlists.length, playable.length); index++) {
      if (playlists[index]) result.push({ kind: "playlist", data: playlists[index] });
      if (artists[index + 1]) result.push({ kind: "artist", data: artists[index + 1] });
      if (playable[index]) result.push({ kind: "song", data: playable[index] });
    }
    if (!newestFirst) return result;

    // Start with the newest item overall, then interleave the newest of each kind.
    const groups = (["song", "artist", "playlist"] as const)
      .map((kind) => result.filter((item) => item.kind === kind))
      .filter((group) => group.length > 0)
      .sort((a, b) => itemAddedAt(b[0]) - itemAddedAt(a[0]));
    const mixed: Item[] = [];
    for (let index = 0; index < Math.max(0, ...groups.map((group) => group.length)); index++) {
      for (const group of groups) {
        if (group[index]) mixed.push(group[index]);
      }
    }
    return mixed;
  }, [artists, playlists, playable, newestFirst]);

  const loopEnabled = items.length >= 5;
  const loopItems = useMemo(() => loopEnabled ? [...items, ...items, ...items] : items, [items, loopEnabled]);

  useEffect(() => {
    if (loading || songsLoading || !scroller.current || !items.length) return;
    const element = scroller.current;
    const cycleWidth = () => {
      const first = element.children[0];
      const repeat = element.children[items.length];
      return first && repeat ? repeat.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
    };
    const centerCard = (index: number) => {
      const card = element.children[index] as HTMLElement | undefined;
      if (!card) return;
      element.scrollLeft += card.getBoundingClientRect().left - element.getBoundingClientRect().left - (element.clientWidth - card.offsetWidth) / 2;
    };

    const initialIndex = newestFirst ? 0 : Math.min(2, items.length - 1);
    if (loopEnabled) {
      if (!initialized.current || element.scrollLeft < cycleWidth() / 2) {
        centerCard(items.length + initialIndex);
      }
    } else if (!initialized.current) {
      centerCard(initialIndex);
    }
    initialized.current = true;

    if (!loopEnabled) return;
    const wrap = () => {
      if (scrollbarDragging.current) return;
      const width = cycleWidth();
      if (!width || width <= element.clientWidth) return;
      const left = element.scrollLeft;
      const middle = left + element.clientWidth / 2;
      if (middle < width) {
        element.scrollLeft = left + width;
      } else if (middle >= width * 2) {
        element.scrollLeft = left - width;
      }
    };
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const onScrollEnd = () => {
      clearTimeout(settleTimer);
      wrap();
    };
    const onScroll = () => {
      clearTimeout(settleTimer);
      // Preserve native trackpad momentum; normalize only after scrolling settles.
      settleTimer = setTimeout(onScrollEnd, 180);
    };
    if (Reflect.has(element, "onscrollend")) {
      element.addEventListener("scrollend", onScrollEnd);
    } else {
      element.addEventListener("scroll", onScroll, { passive: true });
    }
    return () => {
      clearTimeout(settleTimer);
      element.removeEventListener("scrollend", onScrollEnd);
      element.removeEventListener("scroll", onScroll);
    };
  }, [loading, songsLoading, items.length, loopEnabled, newestFirst]);

  function moveCarousel(direction: "prev" | "next") {
    const element = scroller.current;
    if (!element) return;
    const first = element.children[0];
    const second = element.children[1];
    if (!first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    element.scrollBy({ left: (direction === "next" ? 1 : -1) * step, behavior: "smooth" });
  }

  if (loading || songsLoading) return <section className={carouselStyles.shelf} role="status" aria-label="Loading discovery cards"><div className={carouselStyles.scroller} aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <article className={carouselStyles.item} key={index}><div className={carouselStyles.card} style={{ background: "var(--bg-secondary)" }}><span className={`${skeletonStyles.block} ${skeletonStyles.cover}`} /></div>{variant !== "discover3" && <div className={carouselStyles.caption}><span className={skeletonStyles.block}>Explore</span><span className={skeletonStyles.block}>View content</span></div>}</article>)}</div></section>;
  if (!items.length) return null;
  return (
    <section className={carouselStyles.shelf} aria-label="Discover artists, songs and playlists" style={sideArrows ? { "--discover-side-navigation-top": "var(--lift)", "--discover-side-navigation-bottom": "var(--caption-feather)" } as React.CSSProperties : undefined}>
      <div className={carouselStyles.scroller} ref={scroller} tabIndex={0} aria-label="Scroll to explore">
        {loopItems.map((item, index) => {
          const arrow = <span className={carouselStyles.arrow}><ArrowUpRightIcon size={30} strokeWidth={1.5} /></span>;
          if (item.kind === "artist") {
            const artist = item.data;
            return (
              <article className={carouselStyles.item} key={"artist-" + artist.id + "-" + index}>
                <Link className={carouselStyles.card} href={"/artists/" + artist.slug}>
                  <img className={carouselStyles.artistImage} src={artist.hero_image_url || artist.profile_image_url || ""} alt="" style={{ objectPosition: artist.hero_image_position_x + "% " + artist.hero_image_position_y + "%" }} />
                  <span className={carouselStyles.artistShade} />
                  {(artist.name.trim().toLowerCase() === "judah earl" || /founding/i.test(artist.designation || "")) ? <img className={carouselStyles.mark} src="/founding-artist-mark.svg" alt="Founding Artist" /> : null}
                  {variant === "discover3" ? (
                    <div className={carouselStyles.playlistBottom}>
                      <div className={carouselStyles.playlistTitle}>{artist.name}</div>
                      <span className={carouselStyles.pill}>{artist.track_count} {artist.track_count === 1 ? "song" : "songs"}</span>
                    </div>
                  ) : (
                    <span className={carouselStyles.artistName}><span className={carouselStyles.pill}>{artist.name}</span></span>
                  )}
                  {arrow}
                </Link>
                {variant !== "discover3" && <div className={carouselStyles.caption}><span>Explore</span><span>View Artist Page</span></div>}
              </article>
            );
          }
          if (item.kind === "playlist") {
            const playlist = item.data;
            const artwork = playlist.songs.filter((song) => song.coverArt);
            const initialCircleCount = Math.min(3, artwork.length);
            const circles = artwork.slice(0, variant === "discover3" ? 8 : 3);
            const playlistHref = "/curated-playlists/" + playlist.id;
            const queue = playlist.songs.filter((song) => Boolean(song.audioUrl));
            const cardContents = (
              <>
                  <span className={carouselStyles.playlistTop}>Playlists</span>
                  <div className={carouselStyles.playlistBottom}>
                    <div className={carouselStyles.circles}>
                      {circles.map((song, index) => {
                        const extra = variant === "discover3" && index >= initialCircleCount;
                        if (variant !== "discover3") return <img key={index} src={song.coverArt || ""} alt="" />;
                        const playing = currentSong?.id === song.id && isPlaying;
                        return (
                          <button
                            key={index}
                            type="button"
                            className={`${discover3Styles.circlePreview}${extra ? ` ${discover3Styles.extraCircle}` : ""}`}
                            style={extra ? { "--circle-enter-delay": `${65 + (index - initialCircleCount) * 45}ms` } as React.CSSProperties : undefined}
                            aria-label={`${playing ? "Pause" : "Play"} ${song.title}`}
                            data-playing={playing ? "true" : undefined}
                            disabled={!song.audioUrl}
                            data-audio-preload-source={song.playbackUrl || undefined}
                            onClick={() => { setQueue(queue); togglePlayPause(song); }}
                          >
                            <img src={song.coverArt || ""} alt="" />
                            <span className={discover3Styles.circlePlayIcon} aria-hidden="true">
                              <PlaybackStateIcon playing={playing} size={17} />
                            </span>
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
                    <div className={carouselStyles.playlistTitle}>{playlist.name}</div>
                    <span className={carouselStyles.pill}>{playlist.song_count ?? playlist.songs.length} songs</span>
                  </div>
                  {arrow}
              </>
            );
            return (
              <article className={carouselStyles.item} key={"playlist-" + playlist.id + "-" + index}>
                {variant === "discover3" ? (
                  <div className={`${carouselStyles.card} ${discover3Styles.playlistCard}`}>
                    <Link className={discover3Styles.playlistCardLink} href={playlistHref} aria-label={`Explore ${playlist.name}`} />
                    {cardContents}
                  </div>
                ) : (
                  <Link className={carouselStyles.card} href={playlistHref}>{cardContents}</Link>
                )}
                {variant !== "discover3" && <div className={carouselStyles.caption}><span>Discover</span><span>Explore Playlist</span></div>}
              </article>
            );
          }
          const song = item.data;
          const active = currentSong?.id === song.id;
          const playing = active && isPlaying;
          return (
            <article className={carouselStyles.item} key={"song-" + song.id + "-" + index} data-audio-preload-source={song.playbackUrl || undefined}>
              <div className={carouselStyles.card}>
                {variant === "discover3" && <button className={discover3Styles.songCardTarget} type="button" tabIndex={-1} aria-label={(playing ? "Pause " : "Play ") + song.title} onClick={() => { setQueue(playable); togglePlayPause(song); }} />}
                <img className={carouselStyles.songBackdrop} src={song.coverArt || ""} alt="" />
                <div className={carouselStyles.songVisual}>
                  {variant === "discover3" ? (
                    <div className={discover3Styles.songArtFrame}>
                      <img className={carouselStyles.songArt} src={song.coverArt || ""} alt="" />
                    </div>
                  ) : (
                    <img className={carouselStyles.songArt} src={song.coverArt || ""} alt="" />
                  )}
                  {(waveformBars.get(song.id)?.length ?? 0) > 0 ? (variant === "discover3" ? (
                    <SeekableCarouselWaveform song={song} bars={waveformBars.get(song.id)!} active={active} onSeek={(progress) => { setQueue(playable); seekTo(song, progress, active ? isPlaying : true); }} />
                  ) : (
                    <svg className={carouselStyles.songWaveform} viewBox="0 0 160 24" preserveAspectRatio="none" aria-hidden="true" fill="currentColor">
                      {waveformBars.get(song.id)?.map((height, barIndex) => (
                        <rect key={barIndex} x={barIndex * 2.5} y={(24 - height) / 2} width={1} height={height} />
                      ))}
                    </svg>
                  )) : null}
                </div>
                <div className={carouselStyles.songInfo}>
                  <button className={carouselStyles.play} type="button" aria-label={(playing ? "Pause " : "Play ") + song.title} onClick={() => { setQueue(playable); togglePlayPause(song); }}><PlaybackStateIcon playing={playing} size={17} /></button>
                  <span className={carouselStyles.songCopy}><span>{song.title}</span><span>{song.artist}</span></span>
                </div>
              </div>
              {variant !== "discover3" && <div className={carouselStyles.caption}><span>Listen</span><span>{song.title}</span></div>}
            </article>
          );
        })}
      </div>
      {sideArrows ? <ShelfIndicatorNavigation
        label="discover cards"
        scrollerRef={scroller}
        itemCount={items.length}
        loopItemCount={loopEnabled ? items.length : undefined}
        onPrev={() => moveCarousel("prev")}
        onNext={() => moveCarousel("next")}
        sideArrows
      /> : variant === "discover3" ? <div className={discover3Styles.shelfNavigation}>
        <ShelfIndicatorNavigation
          label="discover cards"
          scrollerRef={scroller}
          itemCount={items.length}
          loopItemCount={loopEnabled ? items.length : undefined}
          onPrev={() => moveCarousel("prev")}
          onNext={() => moveCarousel("next")}
          progressScrollbar
          onProgressPointerDown={() => { scrollbarDragging.current = true; }}
          onProgressPointerUp={() => { scrollbarDragging.current = false; }}
        />
      </div> : <ShelfIndicatorNavigation
        label="discover cards"
        scrollerRef={scroller}
        itemCount={items.length}
        loopItemCount={loopEnabled ? items.length : undefined}
        onPrev={() => moveCarousel("prev")}
        onNext={() => moveCarousel("next")}
        className="audioflume-home-reference-width"
        progressScrollbar
        onProgressPointerDown={() => { scrollbarDragging.current = true; }}
        onProgressPointerUp={() => { scrollbarDragging.current = false; }}
      />}
      {sideArrows && fullWidthScrollbar && variant === "discover3" && items.length > 1 ? (
        <div className={discover3Styles.fullWidthShelfNavigation}>
          <ShelfIndicatorNavigation
            label="discover cards"
            scrollerRef={scroller}
            itemCount={items.length}
            loopItemCount={loopEnabled ? items.length : undefined}
            onPrev={() => moveCarousel("prev")}
            onNext={() => moveCarousel("next")}
            sideArrows={false}
            fullWidthScrollbar
            progressScrollbar
            onProgressPointerDown={() => { scrollbarDragging.current = true; }}
            onProgressPointerUp={() => { scrollbarDragging.current = false; }}
          />
        </div>
      ) : null}
    </section>
  );
}
