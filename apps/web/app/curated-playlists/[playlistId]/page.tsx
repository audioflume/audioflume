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
import { useEffect, useMemo, useRef, useState } from "react";

import "@/app/music/music-library-redesign.css";
import "@/app/playlist-detail-unified.css";
import "./curated-playlist-detail.css";
import "@/app/home-page.css";
import "@/app/web-music-song-cards.css";
import discoverStyles from "@/app/discover3/Discover3.module.css";
import styles from "./SimplePlaylist.module.css";


type FeaturedArtist = {
  id: string;
  name: string;
  slug: string | null;
  image: string | null;
  trackCount: number;
};

type SimilarSoundTag = {
  type: "genre" | "mood";
  value: string;
};

function SouthwestArrowGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M17 17L7 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15 7H7V15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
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

function formatSongCount(songs: CuratedPlaylistSong[]) {
  const totalSeconds = Math.round(songs.reduce((total, song) => total + (Number.isFinite(song.duration) ? Math.max(0, song.duration) : 0), 0));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${songs.length} track${songs.length === 1 ? "" : "s"} - ${minutes}:${seconds} min`;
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
  const [featuredArtists, setFeaturedArtists] = useState<FeaturedArtist[] | null>(null);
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

  useEffect(() => {
    const desktop = window.matchMedia("(width > 690px)");
    let controller: AbortController | undefined;

    function loadFeaturedArtists() {
      controller?.abort();
      if (!desktop.matches || !playlistId) return;
      const request = new AbortController();
      controller = request;
      setFeaturedArtists(null);
      void fetch(`/api/curated-playlists/${encodeURIComponent(playlistId)}/featured-artists`, { signal: request.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Unable to load featured artists");
          const data = await response.json();
          if (!request.signal.aborted) setFeaturedArtists(Array.isArray(data) ? data : []);
        })
        .catch(() => {
          if (!request.signal.aborted) setFeaturedArtists([]);
        });
    }

    loadFeaturedArtists();
    desktop.addEventListener("change", loadFeaturedArtists);
    return () => {
      controller?.abort();
      desktop.removeEventListener("change", loadFeaturedArtists);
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
  const playlistSong = playableSongs.find(song => song.id === currentSong?.id) ?? playableSongs[0];
  const playlistPlaying = Boolean(playlistSong && playlistSong.id === currentSong?.id && isPlaying);
  const displayFeaturedArtists = useMemo(() => {
    const profiles = featuredArtists ?? [];
    const credits = new Map<string, FeaturedArtist & { songIds: Set<string> }>();

    for (const song of [...songs].sort((a, b) => a.position - b.position)) {
      const name = song.artist.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const credit = credits.get(key) ?? {
        id: `credit:${key}`,
        name,
        slug: null,
        image: null,
        trackCount: 0,
        songIds: new Set<string>(),
      };
      credit.songIds.add(song.id);
      credit.trackCount = credit.songIds.size;
      credit.slug = credit.slug || song.artistSlug || null;
      credit.image = credit.image || song.coverArt || null;
      credits.set(key, credit);
    }

    const combined = profiles.map((profile) => ({
      ...profile,
      image: profile.image || credits.get(profile.name.trim().toLowerCase())?.image || null,
    }));
    for (const credit of credits.values()) {
      if (profiles.some((profile) =>
        (credit.slug && credit.slug === profile.slug) ||
        credit.name.toLowerCase() === profile.name.trim().toLowerCase()
      )) continue;
      combined.push({
        id: credit.id,
        name: credit.name,
        slug: credit.slug,
        image: credit.image,
        trackCount: credit.trackCount,
      });
    }
    return combined
      .sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name))
      .slice(0, 3);
  }, [songs, featuredArtists]);

  const hasFeaturedArtists = displayFeaturedArtists.length > 0 || featuredArtists === null;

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
          {loading ? (
            <div className={styles.layout}>
              <div className={styles.hero}>
              <div className={`${styles.integratedLayout} ${styles.withFeaturedArtists}`}>
                <Link href="/curated-playlists" className={styles.backLink}>
                  <SouthwestArrowGlyph />
                  Back to playlists
                </Link>
                <aside className={styles.artworkColumn}>
                  <div className={styles.artworkFrame} aria-hidden="true" />
                </aside>
                <div className={styles.headingPlaceholder} aria-hidden="true" />
                <div className={styles.featuredArtistsPlaceholder} aria-hidden="true" />
              </div>
              </div>
              <div className={`${styles.songRows} audioflume-home-reference-new-songs audioflume-discover-music-rows`}>
                <MusicListShell title={null}><SkeletonSongList count={10} musicLayout showWideMusicMeta showDivider={false} animated={false} /></MusicListShell>
              </div>
            </div>
          ) : error ? (
            <div className={styles.error}>
              <div className="playlist-detail-empty">
                <h2>Couldn&apos;t load playlist</h2>
                <p>{error}</p>
              </div>
            </div>
          ) : (
            <div className={styles.layout}>
              <div className={styles.hero}>
              <div className={`${styles.integratedLayout}${hasFeaturedArtists ? ` ${styles.withFeaturedArtists}` : ""}`}>
                <Link href="/curated-playlists" className={styles.backLink}>
                  <SouthwestArrowGlyph />
                  Back to playlists
                </Link>
                <aside className={styles.artworkColumn}>
                  <div className={styles.artworkFrame}>
                    {(playlist?.cover_image_url || playlist?.feature_cover_image_url) && (
                      <img className={styles.squareArtwork} src={playlist.cover_image_url || playlist.feature_cover_image_url || ""} alt={playlist.name} loading="eager" decoding="sync" fetchPriority="high" />
                    )}
                  </div>
                </aside>
                <div className={styles.playlistHeading}>
                  <div className={styles.headingCopy}>
                    <h1 className={styles.playlistTitle}>{playlist?.name || "Playlist"}</h1>
                    <span className={styles.songCount}>{formatSongCount(filteredSongs)}</span>
                    <div className={styles.actions}>
                      {playlist && (
                        <CuratedPlaylistBookmarkButton playlist={playlist} className={styles.roundAction} />
                      )}
                      <button type="button" onClick={() => void sharePlaylist()} className={styles.roundAction} aria-label={`Share ${playlist?.name || "playlist"}`}>
                        <ShareGlyph />
                      </button>
                    </div>
                    <button className={styles.playButton} type="button" disabled={!playlistSong} aria-label={playlistPlaying ? "Pause playlist" : "Play playlist"} data-audio-preload-source={playlistSong?.playbackUrl || undefined} onClick={() => { if (!playlistSong) return; setQueue(playableSongs); togglePlayPause(playlistSong); }}>
                      <PlaybackStateIcon playing={playlistPlaying} size={20} />
                    </button>
                  </div>
                </div>
                {featuredArtists === null && displayFeaturedArtists.length === 0 ? (
                  <div className={styles.featuredArtistsPlaceholder} aria-hidden="true" />
                ) : displayFeaturedArtists.length > 0 && (
                  <section className={styles.featuredArtists} aria-labelledby="playlist-featured-artists">
                    <h2 id="playlist-featured-artists" className={styles.featuredArtistsTitle}>Featured artists</h2>
                    <div className={styles.featuredArtistList}>
                      {displayFeaturedArtists.map((artist) => {
                        const content = (
                          <>
                            <div className={styles.featuredArtistArtwork}>
                              {artist.image ? (
                                <img src={artist.image} alt="" loading="lazy" />
                              ) : (
                                <span aria-hidden="true">{artist.name.slice(0, 1)}</span>
                              )}
                            </div>
                            <span className={styles.featuredArtistName}>{artist.name}</span>
                            <span className={styles.featuredArtistMeta}>{artist.trackCount} track{artist.trackCount === 1 ? "" : "s"}</span>
                          </>
                        );
                        return artist.slug ? (
                          <Link key={artist.id} href={`/artists/${artist.slug}`} className={styles.featuredArtistCard}>
                            {content}
                          </Link>
                        ) : (
                          <div key={artist.id} className={styles.featuredArtistCard}>
                            {content}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
              </div>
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
