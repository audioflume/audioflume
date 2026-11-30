"use client";

import { MusicListShell } from "@filmwave/shared";
import Link from "next/link";
import Footer from "@/components/Footer";
import CuratedPlaylistBookmarkButton from "@/components/curated/CuratedPlaylistBookmarkButton";
import type { CSSProperties } from "react";
import SkeletonSongList from "@/components/SkeletonSongCard";
import SongCard from "@/components/SongCard";
import Toast from "@/components/Toast";
import FilterTags from "@/components/FilterTags";
import PauseIcon from "@/components/icons/PauseIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import SearchIcon from "@/components/icons/SearchIcon";
import {
  quickFilterButtonClass,
  quickFilterButtonActiveClass,
} from "@/components/uiClasses";
import { useFavorites } from "@/context/FavoritesContext";
import { usePlayer } from "@/context/PlayerContext";
import { useUserPreferences } from "@/context/UserPreferencesContext";
import type { CuratedPlaylist, CuratedPlaylistSong } from "@/lib/curatedPlaylists";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import artistDrawerStyles from "@/components/artists/PublicArtistCollectionDrawer.module.css";
import "@/app/music/music-library-redesign.css";
import "./experimental.css";
import LegacySimilarSounds from "./LegacySimilarSounds";

const QUICK_FILTERS = [
  { label: "Default", value: "default" },
  { label: "Alphabetical", value: "alphabetical" },
  { label: "Liked", value: "liked" },
] as const;

const FALLBACK_BACKGROUND =
  "linear-gradient(135deg,#372f4f 0%,#111111 48%,#75649a 100%)";

type QuickFilterValue = (typeof QUICK_FILTERS)[number]["value"];
type SimilarSoundTag = {
  type: "genre" | "mood";
  value: string;
};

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

function NortheastArrowGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 17L17 7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M9 7H17V15"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlaylistDetailSkeleton() {
  return (
    <div className="legacy-playlist-detail-card">
      <div className="legacy-playlist-detail-card-inner">
        <section className="legacy-playlist-detail-hero legacy-playlist-detail-skeleton-hero">
          <div className="legacy-playlist-detail-cover legacy-playlist-detail-skeleton-cover skeleton-block" />
          <div className="min-w-0">
            <div className="legacy-playlist-detail-skeleton-kicker skeleton-block" />
            <div className="legacy-playlist-detail-skeleton-title skeleton-block" />
            <div className="legacy-playlist-detail-skeleton-meta">
              <div className="legacy-playlist-detail-skeleton-meta-line skeleton-block" />
              <div className="legacy-playlist-detail-skeleton-meta-line short skeleton-block" />
            </div>
            <div className="legacy-playlist-detail-actions">
              <div className="legacy-playlist-detail-skeleton-button skeleton-block" />
              <div className="legacy-playlist-detail-skeleton-button secondary skeleton-block" />
            </div>
          </div>
        </section>
        <section className="legacy-playlist-detail-section">
          <SkeletonSongList />
        </section>
      </div>
    </div>
  );
}

function getTopGenres(songs: CuratedPlaylistSong[]) {
  const counts = new Map<string, number>();
  songs.forEach((song) => {
    song.genres.forEach((genre) => {
      counts.set(genre, (counts.get(genre) || 0) + 1);
    });
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([genre]) => genre);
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

function playCoverVideo(element: HTMLElement) {
  const video = element.querySelector<HTMLVideoElement>("video");
  if (!video) return;
  video.pause();
  video.currentTime = 0;
  void video.play().catch(() => {});
}

function pauseCoverVideo(element: HTMLElement) {
  element.querySelector<HTMLVideoElement>("video")?.pause();
}

export default function ExperimentalPlaylistPage() {
  const params = useParams();
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const { favoriteIdSet } = useFavorites();
  const { showEditPointMarkers, setShowEditPointMarkers } = useUserPreferences();

  const playlistId = String(params.playlistId || "");
  const playerVisible = !!currentSong;
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [playlist, setPlaylist] = useState<CuratedPlaylist | null>(null);
  const [songs, setSongs] = useState<CuratedPlaylistSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilterValue>("default");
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

  const filteredSongs = useMemo(() => {
    let result = [...searchedSongs];

    if (quickFilter === "liked") {
      result = result.filter((song) => favoriteIdSet.has(song.id));
    } else if (quickFilter === "alphabetical") {
      result = result.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
      );
    } else {
      result = result.sort((a, b) => a.position - b.position);
    }

    return result;
  }, [searchedSongs, quickFilter, favoriteIdSet]);

  const topGenres = useMemo(() => getTopGenres(songs), [songs]);
  const similarSoundTags = useMemo(() => getTopSimilarSoundTags(songs), [songs]);
  const similarSoundsHref = useMemo(
    () => buildSimilarSoundsHref(similarSoundTags),
    [similarSoundTags],
  );
  const currentSongInPlaylist = Boolean(
    currentSong && songs.some((song) => song.id === currentSong.id),
  );
  const playlistIsPlaying = currentSongInPlaylist && isPlaying;

  useEffect(() => {
    setQueue(filteredSongs.filter((song) => song.audioUrl));
  }, [filteredSongs, setQueue]);

  function playFirstSong() {
    const song = filteredSongs.find(song => song.audioUrl);
    if (song) togglePlayPause(song);
  }

  function toggleCoverPlayback() {
    if (playlistIsPlaying && currentSong) {
      togglePlayPause(currentSong);
      return;
    }
    playFirstSong();
  }

  function showToast(message: string) {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(null), 1800);
  }

  async function sharePlaylist() {
    if (!playlist) return;
    const url = new URL(`/curated-playlists/${encodeURIComponent(playlistId)}`, window.location.origin).href;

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

  const stageStyle = {
    "--playlist-detail-cover-image": playlist?.cover_image_url ? `url(${JSON.stringify(playlist.cover_image_url)})` : "none",
  } as CSSProperties;

  return (
    <>
      <main className="legacy-playlist-detail-page">
        <div className="legacy-playlist-detail-shell">
          <div className="legacy-playlist-detail-search-sticky">
            <div
              className="legacy-playlist-detail-search-row"
              onClick={() => searchInputRef.current?.focus()}
            >
              <label className="legacy-playlist-detail-search-inner">
                <SearchIcon className="shrink-0 text-[var(--text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search Playlist"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="legacy-playlist-detail-search-input"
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

        <div className={`legacy-playlist-detail-stage${playlist?.cover_image_url ? " is-backdrop-ready" : ""}`} style={stageStyle}>
          {loading ? (
            <PlaylistDetailSkeleton />
          ) : error ? (
            <div className="legacy-playlist-detail-card">
              <div className="legacy-playlist-detail-card-inner">
                <div className="legacy-playlist-detail-empty">
                  <h2>Couldn&apos;t load playlist</h2>
                  <p>{error}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="legacy-playlist-detail-card">
              <div className="legacy-playlist-detail-card-inner">
                <section className="legacy-playlist-detail-hero">
                  <div
                    className="legacy-playlist-detail-cover"
                    style={{
                      background:
                        playlist?.cover_video_url || playlist?.cover_image_url
                          ? "var(--bg-tertiary)"
                          : FALLBACK_BACKGROUND,
                    }}
                    onMouseEnter={(event) => playCoverVideo(event.currentTarget)}
                    onMouseLeave={(event) => pauseCoverVideo(event.currentTarget)}
                  >
                    {playlist?.cover_video_url ? (
                      <video
                        src={playlist.cover_video_url}
                        poster={playlist.cover_image_url || undefined}
                        muted
                        loop
                        playsInline
                        preload="none"
                        aria-label={`${playlist.name} cover video`}
                      />
                    ) : (
                      playlist?.cover_image_url && (
                        <img src={playlist.cover_image_url} alt={playlist.name} />
                      )
                    )}

                    <button
                      type="button"
                      onClick={toggleCoverPlayback}
                      disabled={filteredSongs.length === 0}
                      className="legacy-playlist-detail-cover-play-button"
                      aria-label={`${playlistIsPlaying ? "Pause" : "Play"} ${playlist?.name || "playlist"}`}
                      aria-pressed={playlistIsPlaying}
                    >
                      {playlistIsPlaying ? (
                        <PauseIcon size={18} />
                      ) : (
                        <PlayIconSmall size={18} />
                      )}
                    </button>
                  </div>

                  <div className="min-w-0">
                    <span className="legacy-playlist-detail-kicker">
                      {playlist?.kicker || "Curated Playlist"}
                    </span>
                    <h1 className="legacy-playlist-detail-title">
                      {playlist?.name || "Playlist"}
                    </h1>
                    <p className="legacy-playlist-detail-meta">
                      {playlist?.playlist_group && (
                        <>
                          <span>{playlist.playlist_group}</span>
                          <span className="legacy-playlist-detail-dot">·</span>
                        </>
                      )}
                      <span>{formatSongCount(filteredSongs.length)}</span>
                      {topGenres.length > 0 && (
                        <>
                          <span className="legacy-playlist-detail-dot">·</span>
                          <span>{topGenres.join(" · ")}</span>
                        </>
                      )}
                    </p>

                    <div className="legacy-playlist-detail-actions">
                      {playlist && <CuratedPlaylistBookmarkButton playlist={playlist} className={artistDrawerStyles.roundAction} />}
                      <button
                        type="button"
                        onClick={() => void sharePlaylist()}
                        className={artistDrawerStyles.roundAction}
                        aria-label={`Share ${playlist?.name || "playlist"}`}
                      >
                        <ShareGlyph />
                      </button>
                    </div>

                    <div className="legacy-playlist-detail-hero-secondary-actions">
                      <Link
                        href={similarSoundsHref}
                        className="legacy-playlist-detail-hero-secondary-action legacy-playlist-detail-explore-similar-action"
                      >
                        Explore Similar Sounds
                        <NortheastArrowGlyph />
                      </Link>
                    </div>
                  </div>
                </section>

                <div className="legacy-playlist-detail-quick-row">
                  {QUICK_FILTERS.map((filter) => {
                    const isActive = quickFilter === filter.value;
                    return (
                      <button
                        key={filter.value}
                        type="button"
                        onClick={() => setQuickFilter(filter.value)}
                        className={`${quickFilterButtonClass} ${
                          isActive ? quickFilterButtonActiveClass : ""
                        }`}
                      >
                        {filter.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setShowEditPointMarkers(!showEditPointMarkers)}
                    className={`${quickFilterButtonClass} ${
                      showEditPointMarkers ? quickFilterButtonActiveClass : ""
                    }`}
                    aria-pressed={showEditPointMarkers}
                  >
                    markers
                  </button>
                </div>

                <section className="legacy-playlist-detail-section">
                  {songs.length === 0 ? (
                    <div className="legacy-playlist-detail-empty">
                      <h2>No songs yet</h2>
                      <p>This curated playlist doesn&apos;t have any songs yet.</p>
                    </div>
                  ) : filteredSongs.length === 0 ? (
                    <div className="legacy-playlist-detail-empty">
                      <h2>No songs found</h2>
                      <p>Try searching for a different title, artist, genre, mood, or tag.</p>
                    </div>
                  ) : (
                    <MusicListShell title={null}>
                      {filteredSongs.map((song, index) => (
                        <SongCard
                          key={song.id}
                          song={song}
                          isFirst={index === 0}
                          isLast={index === filteredSongs.length - 1}
                          showDivider={false}
                          showEditPointMarkers={showEditPointMarkers}
                        />
                      ))}
                    </MusicListShell>
                  )}
                </section>
              </div>
            </div>
          )}
          {!loading && !error && playlist && <LegacySimilarSounds playlistId={playlistId} />}
        </div>

        {!loading && (
          <div
            className="legacy-playlist-detail-footer-shell"
            style={{ paddingBottom: playerVisible ? "72px" : "8px" }}
          >
            <Footer />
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
