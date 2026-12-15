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
import ChevronLeftIcon from "@/components/icons/ChevronLeftIcon";
import Link from "next/link";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { usePlayer } from "@/context/PlayerContext";
import { useUserPreferences } from "@/context/UserPreferencesContext";
import type { CuratedPlaylist, CuratedPlaylistSong } from "@/lib/curatedPlaylists";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import artistDrawerStyles from "@/components/artists/PublicArtistCollectionDrawer.module.css";
import "@/app/music/music-library-redesign.css";
import "@/app/playlist-detail-unified.css";
import "./curated-playlist-detail.css";
import "@/app/home-page.css";
import "@/app/web-music-song-cards.css";
import discoverStyles from "@/app/discover3/Discover3.module.css";
import styles from "./SimplePlaylist.module.css";

const FALLBACK_BACKGROUND =
  "linear-gradient(135deg,#372f4f 0%,#111111 48%,#75649a 100%)";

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

function formatLastUpdated(timestamp: string) {
  const seconds = Math.max(0, (Date.now() - Date.parse(timestamp)) / 1000);
  if (seconds < 60) return "just now";
  const units = [
    ["year", 31536000],
    ["month", 2629800],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const;
  for (const [unit, duration] of units) {
    if (seconds >= duration) {
      const count = Math.floor(seconds / duration);
      return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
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

export default function CuratedPlaylistDetailPage() {
  const params = useParams();
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const { showEditPointMarkers } = useUserPreferences();

  const playlistId = String(params.playlistId || "");
  const playerVisible = !!currentSong;
  const searchInputRef = useRef<HTMLInputElement>(null);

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

  const collageImages = useMemo(() => {
    const unique = [...new Set([...songs]
      .sort((a, b) => a.position - b.position)
      .map(song => song.coverArt?.trim())
      .filter((url): url is string => Boolean(url)))];
    return unique.slice(0, 24);
  }, [songs]);

  const [readyCollage, setReadyCollage] = useState<{ source: string[]; images: string[] } | null>(null);

  useEffect(() => {
    if (collageImages.length <= 1) return;
    let cancelled = false;
    const pending = collageImages.map(url => {
      return new Promise<string | null>(resolve => {
        const image = new window.Image();
        image.loading = "eager";
        image.decoding = "sync";
        image.fetchPriority = "high";
        image.onload = () => resolve(url);
        image.onerror = () => resolve(null);
        image.src = url;
      });
    });
    void Promise.all(pending).then(results => {
      if (!cancelled) {
        setReadyCollage({
          source: collageImages,
          images: results.filter((url): url is string => url !== null),
        });
      }
    });
    return () => { cancelled = true; };
  }, [collageImages]);

  const loadedCollageImages = readyCollage?.source === collageImages ? readyCollage.images : null;

  const playableSongs = filteredSongs.filter(song => Boolean(song.audioUrl));
  const playlistSong = playableSongs.find(song => song.id === currentSong?.id) ?? playableSongs[0];
  const playlistPlaying = Boolean(playlistSong && playlistSong.id === currentSong?.id && isPlaying);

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

      <main className={`${discoverStyles.page} ${styles.page}`}>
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
          <Link href="/curated-playlists" className={styles.backLink}>
            <ChevronLeftIcon size={14} />
            Back to playlists
          </Link>
          {loading ? (
            <div className={styles.loading}>
              <section className={styles.bannerSection}>
                <div className={`${styles.banner} skeleton-block`} />
                <div className={`${styles.banner} skeleton-block`} />
              </section>
              <div className={`${discoverStyles.songRows} audioflume-home-reference-new-songs audioflume-discover-music-rows`}>
                <MusicListShell title={null}><SkeletonSongList count={10} musicLayout showWideMusicMeta showDivider={false} /></MusicListShell>
              </div>
            </div>
          ) : error ? (
            <div className="playlist-detail-empty">
              <h2>Couldn&apos;t load playlist</h2>
              <p>{error}</p>
            </div>
          ) : (
            <div>
                <section className={styles.bannerSection}>
                  <div
                    className={styles.banner}
                    style={{
                      background:
                        playlist?.cover_video_url || playlist?.feature_cover_image_url || playlist?.cover_image_url
                          ? "var(--bg-tertiary)"
                          : FALLBACK_BACKGROUND,
                    }}
                    onMouseEnter={(event) => playCoverVideo(event.currentTarget)}
                    onMouseLeave={(event) => pauseCoverVideo(event.currentTarget)}
                  >
                    {collageImages.length > 1 ? (
                      <div className={styles.collage} aria-hidden="true">
                        {loadedCollageImages && loadedCollageImages.length > 0 && Array.from({ length: 6 }, (_, column) => (
                          <div key={column} className={styles.collageColumn}>
                            {Array.from({ length: 4 }, (_, row) => {
                              const image = loadedCollageImages[(row * 6 + column) % loadedCollageImages.length];
                              return <img key={row} src={image} alt="" loading="eager" decoding="sync" draggable={false} />;
                            })}
                          </div>
                        ))}
                        {loadedCollageImages?.length === 0 && (playlist?.feature_cover_image_url || playlist?.cover_image_url) && (
                          <img className={styles.collageFallback} src={playlist.feature_cover_image_url || playlist.cover_image_url || ""} alt="" />
                        )}
                      </div>
                    ) : collageImages.length === 1 ? (
                      <img src={collageImages[0]} alt="" loading="eager" decoding="sync" fetchPriority="high" />
                    ) : playlist?.cover_video_url ? (
                      <video
                        src={playlist.cover_video_url}
                        poster={playlist.feature_cover_image_url || playlist.cover_image_url || undefined}
                        muted
                        loop
                        playsInline
                        preload="none"
                        aria-label={`${playlist.name} cover video`}
                      />
                    ) : (
                      (playlist?.feature_cover_image_url || playlist?.cover_image_url) && (
                        <img src={playlist.feature_cover_image_url || playlist.cover_image_url || ""} alt={playlist.name} />
                      )
                    )}

                  <button
                    type="button"
                    className={styles.playButton}
                    disabled={!playlistSong}
                    aria-label={playlistPlaying ? "Pause playlist" : "Play playlist"}
                    data-audio-preload-source={playlistSong?.playbackUrl || undefined}
                    onClick={() => {
                      if (!playlistSong) return;
                      setQueue(playableSongs);
                      togglePlayPause(playlistSong);
                    }}
                  >
                    <span className={styles.playCircle}>
                      <PlaybackStateIcon playing={playlistPlaying} size={15} />
                    </span>
                    <span>{playlistPlaying ? "Pause" : `Listen to ${playlist?.name || "playlist"}`}</span>
                  </button>
                  </div>
                  <div className={styles.banner} style={{ background: FALLBACK_BACKGROUND }}>
                    {(playlist?.cover_image_url || playlist?.feature_cover_image_url) && (
                      <img src={playlist.cover_image_url || playlist.feature_cover_image_url || ""} alt="" loading="eager" decoding="sync" fetchPriority="high" />
                    )}
                  </div>
                </section>
                <div className={styles.details}>
                <div className={styles.heading}>
                  <h1 className={styles.title}>{playlist?.name || "Playlist"}</h1>
                <div className={styles.meta}>
                  <div className={styles.stats}>
                    <span className="playlist-detail-stat-count">{formatSongCount(filteredSongs.length)}</span>
                    {playlist?.updated_at && Number.isFinite(Date.parse(playlist.updated_at)) && (
                      <time className="playlist-detail-stat-count" dateTime={playlist.updated_at}>Last updated {formatLastUpdated(playlist.updated_at)}</time>
                    )}
                  </div>
                </div>
                </div>

                <div className={styles.actions}>
                  {playlist && (
                    <CuratedPlaylistBookmarkButton
                      playlist={playlist}
                      className={artistDrawerStyles.roundAction}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => void sharePlaylist()}
                    className={artistDrawerStyles.roundAction}
                    aria-label={`Share ${playlist?.name || "playlist"}`}
                  >
                    <ShareGlyph />
                  </button>
                </div>

                </div>
                <section className={`${discoverStyles.songRows} audioflume-home-reference-new-songs audioflume-discover-music-rows`}>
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
