"use client";

import { MusicListShell } from "@filmwave/shared";
import Footer from "@/components/Footer";
import CuratedPlaylistBookmarkButton from "@/components/curated/CuratedPlaylistBookmarkButton";
import RecentPlaylistTracker from "@/components/RecentPlaylistTracker";
import SkeletonSongList from "@/components/SkeletonSongCard";
import SongCard from "@/components/SongCard";
import Toast from "@/components/Toast";
import FilterTags from "@/components/FilterTags";
import SearchIcon from "@/components/icons/SearchIcon";
import Link from "next/link";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer } from "@/context/PlayerContext";
import { useUserPreferences } from "@/context/UserPreferencesContext";
import type { CuratedPlaylist, CuratedPlaylistSong } from "@/lib/curatedPlaylists";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import "@/app/music/music-library-redesign.css";
import "@/app/playlist-detail-unified.css";
import "./curated-playlist-detail.css";
import "@/app/home-page.css";
import "@/app/web-music-song-cards.css";
import discoverStyles from "@/app/discover3/Discover3.module.css";
import ShelfIndicatorNavigation from "@/components/ShelfIndicatorNavigation";
import styles from "./SimplePlaylist.module.css";


type SimilarSoundTag = {
  type: "genre" | "mood";
  value: string;
};

function SouthwestArrowGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M17 17L7 7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M15 7H7V15"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShareGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="14.5" cy="4.5" r="2.25" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="5.5" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="14.5" cy="15.5" r="2.25" stroke="currentColor" strokeWidth="1.4" />
      <path d="m7.5 8.9 5-3.1M7.5 11.1l5 3.1" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function getTopSimilarSoundTags(songs: CuratedPlaylistSong[]) {
  const counts = new Map<string, { tag: SimilarSoundTag; count: number }>();

  songs.forEach((song) => {
    song.genres.forEach((genre) => {
      const value = genre.trim();
      if (!value) return;
      const key = `genre:${value.toLowerCase()}`;
      const current = counts.get(key);
      counts.set(key, {
        tag: current?.tag ?? { type: "genre", value },
        count: (current?.count ?? 0) + 1,
      });
    });

    song.moods.forEach((mood) => {
      const value = mood.trim();
      if (!value) return;
      const key = `mood:${value.toLowerCase()}`;
      const current = counts.get(key);
      counts.set(key, {
        tag: current?.tag ?? { type: "mood", value },
        count: (current?.count ?? 0) + 1,
      });
    });
  });

  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map(({ tag }) => tag);
}

function buildSimilarSoundsHref(tags: SimilarSoundTag[]) {
  if (tags.length === 0) return "/music";

  const params = new URLSearchParams();
  tags.forEach((tag) => params.append(tag.type, tag.value));
  return `/music?${params.toString()}`;
}

function formatSongCount(count: number) {
  return `${count} song${count === 1 ? "" : "s"}`;
}



export default function CuratedPlaylistDetailPage() {
  const params = useParams();
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const { showEditPointMarkers } = useUserPreferences();

  const playlistId = String(params.playlistId || "");
  const playerVisible = !!currentSong;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cancelScrollRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelScrollRef.current?.(), []);

  const [playlist, setPlaylist] = useState<CuratedPlaylist | null>(null);
  const [songs, setSongs] = useState<CuratedPlaylistSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPlaylist() {
      try {
        setLoading(true);
        setError("");

        const [playlistRes, songsRes] = await Promise.all([
          fetch(`/api/curated-playlists/${encodeURIComponent(playlistId)}`),
          fetch(`/api/curated-playlists/${encodeURIComponent(playlistId)}/songs`),
        ]);

        const playlistData = await playlistRes.json();
        const songsData = await songsRes.json();

        if (!playlistRes.ok) {
          throw new Error(playlistData?.error || "Failed to load playlist");
        }
        if (!songsRes.ok) {
          throw new Error(songsData?.error || "Failed to load songs");
        }
        if (!Array.isArray(songsData)) {
          throw new Error("Invalid songs response");
        }

        if (!cancelled) {
          setPlaylist(playlistData);
          setSongs(songsData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load playlist");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (playlistId) void loadPlaylist();
    return () => {
      cancelled = true;
    };
  }, [playlistId]);

  const searchedSongs = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return songs;
    return songs.filter((song) => {
      const text = [
        song.title,
        song.artist,
        song.key,
        ...song.genres,
        ...song.moods,
        ...song.instruments,
        ...song.builds,
        ...song.vocals,
      ]
        .join(" ")
        .toLowerCase();
      return text.includes(query);
    });
  }, [songs, search]);

  const filteredSongs = useMemo(() => [...searchedSongs].sort((a, b) => a.position - b.position), [searchedSongs]);

  const playableSongs = filteredSongs.filter(song => Boolean(song.audioUrl));
  function moveShelf(direction: number) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const first = scroller.children[0];
    const second = scroller.children[1];
    if (!first || !second) return;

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


  const similarSoundTags = useMemo(() => getTopSimilarSoundTags(songs), [songs]);
  const similarSoundsHref = useMemo(
    () => buildSimilarSoundsHref(similarSoundTags),
    [similarSoundTags],
  );

  useEffect(() => {
    setQueue(filteredSongs.filter((song) => song.audioUrl));
  }, [filteredSongs, setQueue]);


  function showToast(message: string) {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(null), 1800);
  }

  async function sharePlaylist() {
    if (!playlist) return;
    const url = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({ title: playlist.name, url });
        showToast("Playlist shared");
        return;
      }
      if (!navigator.clipboard) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(url);
      showToast("Playlist link copied");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      showToast("Could not share playlist");
    }
  }

  return (
    <>
      <RecentPlaylistTracker />

      <main className={`${discoverStyles.page} ${styles.page}`} style={{ "--shelf-side-navigation-background": "transparent", "--shelf-side-navigation-backdrop": "none" } as CSSProperties}>
        <div className="playlist-detail-shell">
          <div className="playlist-detail-search-sticky">
            <div
              className="playlist-detail-search-row"
              onClick={() => searchInputRef.current?.focus()}
            >
              <label className="playlist-detail-search-inner">
                <SearchIcon className="shrink-0 text-[var(--text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search Playlist"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="playlist-detail-search-input"
                />
              </label>

              <FilterTags
                selectedMoods={[]}
                selectedGenres={[]}
                selectedInstruments={[]}
                selectedBuilds={[]}
                selectedVocals={[]}
                selectedDurations={[]}
                instrumental={false}
                bpmValue={null}
                keyValue={null}
                selectedPlaylist={null}
                shuffleActive={false}
                onRemoveMood={() => {}}
                onRemoveGenre={() => {}}
                onRemoveInstrument={() => {}}
                onRemoveBuild={() => {}}
                onRemoveVocal={() => {}}
                onRemoveDuration={() => {}}
                onRemoveInstrumental={() => {}}
                onRemoveBpm={() => {}}
                onRemoveKey={() => {}}
                onRemovePlaylist={() => {}}
                onRemoveShuffle={() => {}}
              />
            </div>
          </div>
        </div>

        <div className={styles.content} data-explore-similar-href={similarSoundsHref}>
          {loading ? (
            <div className={styles.layout}>
              <div className={styles.shelfBack}>
                <Link href="/curated-playlists" className={styles.backLink}>
                  <SouthwestArrowGlyph />
                  Back to playlists
                </Link>
              </div>
              <div className={`${discoverStyles.stackedSectionRow} filmwave-section-heading-row`}>
                <div className={styles.headingPlaceholder} aria-hidden="true" />
              </div>
              <section className={`${discoverStyles.watching} ${styles.songShelf}`} aria-label="Loading playlist songs">
                <div className={`${discoverStyles.artistScroller} ${styles.songScroller}`}>
                  {Array.from({ length: 3 }, (_, index) => (
                    <article key={index} className={`${discoverStyles.artistCard} ${styles.shelfPlaceholder}`} aria-hidden="true" />
                  ))}
                </div>
              </section>
              <div className={`${styles.songRows} audioflume-home-reference-new-songs audioflume-discover-music-rows`}>
                <MusicListShell title={null}><SkeletonSongList count={10} musicLayout showWideMusicMeta showDivider={false} animated={false} /></MusicListShell>
              </div>
            </div>
          ) : error ? (
            <div className={styles.error}>
              <Link href="/curated-playlists" className={styles.backLink}>
                <SouthwestArrowGlyph />
                Back to playlists
              </Link>
              <div className="playlist-detail-empty">
                <h2>Couldn&apos;t load playlist</h2>
                <p>{error}</p>
              </div>
            </div>
          ) : (
            <div className={styles.layout}>
              <div className={styles.shelfBack}>
                <Link href="/curated-playlists" className={styles.backLink}>
                  <SouthwestArrowGlyph />
                  Back to playlists
                </Link>
              </div>
              <div className={`${discoverStyles.stackedSectionRow} filmwave-section-heading-row`}>
                <h1 className={discoverStyles.stackedSectionHeading}>
                  <span>{playlist?.name || "Playlist"}</span>
                  <span>{formatSongCount(filteredSongs.length)}</span>
                </h1>
                <div className={styles.actions}>
                  {playlist && (
                    <CuratedPlaylistBookmarkButton playlist={playlist} className={styles.roundAction} />
                  )}
                  <button type="button" onClick={() => void sharePlaylist()} className={styles.roundAction} aria-label={`Share ${playlist?.name || "playlist"}`}>
                    <ShareGlyph />
                  </button>
                </div>
              </div>
              {filteredSongs.length > 0 && (
                <section className={`${discoverStyles.watching} ${styles.songShelf}`} aria-label="Playlist songs">
                  <div className={`${discoverStyles.artistScroller} ${styles.songScroller}`} ref={scrollerRef} tabIndex={0} aria-label="Scroll through playlist songs">
                    {filteredSongs.map((song, index) => (
                      <article className={discoverStyles.artistCard} key={song.id}>
                        {(song.coverArt || playlist?.cover_image_url) && (
                          <img className={discoverStyles.artistImage} src={song.coverArt || playlist?.cover_image_url || ""} alt="" draggable={false} loading={index < 3 ? "eager" : "lazy"} />
                        )}
                        <div className={discoverStyles.artistShade} />
                        <div className={discoverStyles.identity}>
                          <span>{song.title}</span>
                          <span>{song.artist}</span>
                        </div>
                        <button className={discoverStyles.artistPlay} type="button" disabled={!song.audioUrl} aria-label={`${isPlaying && currentSong?.id === song.id ? "Pause" : "Play"} ${song.title}`} data-audio-preload-source={song.playbackUrl || undefined} onClick={() => { setQueue(playableSongs); togglePlayPause(song); }}>
                          <PlaybackStateIcon playing={isPlaying && currentSong?.id === song.id} size={17} />
                        </button>
                      </article>
                    ))}
                  </div>
                  {filteredSongs.length > 1 && (
                    <ShelfIndicatorNavigation label="playlist songs" scrollerRef={scrollerRef} itemCount={filteredSongs.length} onPrev={() => moveShelf(-1)} onNext={() => moveShelf(1)} sideArrows />
                  )}
                </section>
              )}

                <section className={`${styles.songRows} audioflume-home-reference-new-songs audioflume-discover-music-rows`}>
                  {songs.length === 0 ? (
                    <div className="playlist-detail-empty">
                      <h2>No songs yet</h2>
                      <p>This curated playlist doesn&apos;t have any songs yet.</p>
                    </div>
                  ) : filteredSongs.length === 0 ? (
                    <div className="playlist-detail-empty">
                      <h2>No songs found</h2>
                      <p>Try searching for a different title, artist, genre, mood, or tag.</p>
                    </div>
                  ) : (
                    <MusicListShell title={null}>
                      {filteredSongs.map((song) => (
                        <SongCard
                          key={song.id}
                          song={song}
                          musicLayout
                          showWideMusicMeta
                          showPlaybackStateIcon
                          showDivider={false}
                          showEditPointMarkers={showEditPointMarkers}
                        />
                      ))}
                    </MusicListShell>
                  )}
                </section>
            </div>
          )}
        </div>

        {!loading && (
          <div
            className="playlist-detail-footer-shell"
            style={{ paddingBottom: playerVisible ? "72px" : "8px" }}
          >
            <Footer pageGutter={false} showTopBorder={false} />
          </div>
        )}
      </main>

      <Toast
        message={toastMessage}
        bottomOffset={currentSong ? "88px" : "24px"}
      />
    </>
  );
}
