"use client";

import { MusicListShell } from "@filmwave/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Footer from "@/components/Footer";
import CuratedPlaylistBookmarkButton from "@/components/curated/CuratedPlaylistBookmarkButton";
import PlaylistContributingArtists from "@/components/PlaylistContributingArtists";
import SongCard from "@/components/SongCard";
import SkeletonSongList from "@/components/SkeletonSongCard";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import SearchIcon from "@/components/icons/SearchIcon";
import Toast from "@/components/Toast";
import { usePlayer } from "@/context/PlayerContext";
import { useFavorites } from "@/context/FavoritesContext";
import { useUserPreferences } from "@/context/UserPreferencesContext";
import type { CuratedPlaylist, CuratedPlaylistSong } from "@/lib/curatedPlaylists";
import "@/app/music/music-library-redesign.css";
import "./experimental.css";

type Sort = "default" | "alphabetical" | "liked";

export default function ExperimentalPlaylistPage() {
  const params = useParams();
  const playlistId = String(params.playlistId || "");
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const { favoriteIdSet } = useFavorites();
  const { showEditPointMarkers } = useUserPreferences();
  const [playlist, setPlaylist] = useState<CuratedPlaylist | null>(null);
  const [songs, setSongs] = useState<CuratedPlaylistSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("default");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setPlaylist(null);
    setSongs([]);
    async function load() {
      try {
        const id = encodeURIComponent(playlistId);
        const [details, tracks] = await Promise.all([
          fetch(`/api/curated-playlists/${id}`, { signal: controller.signal }),
          fetch(`/api/curated-playlists/${id}/songs`, { signal: controller.signal }),
        ]);
        const [data, songData] = await Promise.all([details.json(), tracks.json()]);
        if (!details.ok) throw new Error(data?.error || "Could not load playlist");
        if (!tracks.ok || !Array.isArray(songData)) throw new Error("Could not load tracks");
        if (controller.signal.aborted) return;
        setPlaylist(data);
        setSongs(songData);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load playlist");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    if (playlistId) void load();
    return () => controller.abort();
  }, [playlistId]);

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    songs.forEach(song => song.genres.forEach(genre => counts.set(genre, (counts.get(genre) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([genre]) => genre);
  }, [songs]);

  const visibleSongs = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = songs.filter(song => {
      if (sort === "liked" && !favoriteIdSet.has(song.id)) return false;
      return !query || [song.title, song.artist, song.key, ...song.genres, ...song.moods, ...song.instruments].join(" ").toLowerCase().includes(query);
    });
    return result.sort((a, b) => sort === "alphabetical" ? a.title.localeCompare(b.title) : a.position - b.position);
  }, [songs, search, sort, favoriteIdSet]);

  const playable = useMemo(() => visibleSongs.filter(song => song.audioUrl), [visibleSongs]);
  useEffect(() => {
    if (!loading && !error) setQueue(playable);
  }, [playable, setQueue, loading, error]);

  const selected = playable.find(song => song.id === currentSong?.id);
  const playing = Boolean(selected && isPlaying);
  const cover = playlist?.cover_image_url || undefined;
  const hero = playlist?.feature_cover_image_url || cover;
  const total = songs.length;
  async function share() {
    try {
      const url = new URL(`/curated-playlists/${encodeURIComponent(playlistId)}`, window.location.origin).href;
      if (navigator.share) await navigator.share({ title: playlist?.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setToast("Playlist link copied");
        window.setTimeout(() => setToast(null), 1800);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setToast("Could not share playlist");
      window.setTimeout(() => setToast(null), 1800);
    }
  }

  return (
    <main className="af-playlist-experiment" style={{ paddingBottom: currentSong ? 88 : 16 }}>
      <div className="af-pe-breadcrumb">
        <Link href="/curated-playlists">Curated playlists</Link><span aria-hidden="true">/</span><span>{playlist?.name || "Collection"}</span>
        <Link className="af-pe-original" href={`/curated-playlists/${encodeURIComponent(playlistId)}`}>Original layout</Link>
      </div>
      {loading ? <div className="af-pe-content"><SkeletonSongList /></div> : error || !playlist ? (
        <div className="af-pe-content"><h1>Could not load playlist</h1><p role="alert">{error}</p></div>
      ) : <>
        <section className="af-pe-masthead">
          {hero && <div className="af-pe-landscape" style={{ backgroundImage: `url(${JSON.stringify(hero)})` }} aria-hidden="true" />}
          <div className="af-pe-hero-inner">
            <div className="af-pe-editorial">
              <div className="af-pe-eyebrow"><span className="af-pe-dot" /> Audioflume collections <span className="af-pe-rule" /> Curated selection</div>
              <h1>{playlist.name}</h1>
              {playlist.description && <p className="af-pe-description">{playlist.description}</p>}
              <div className="af-pe-genres">{genres.map(genre => <span key={genre}>{genre}</span>)}</div>
              <div className="af-pe-actions">
                <button type="button" className="af-pe-play" disabled={!playable.length} onClick={() => { const song = selected || playable[0]; if (song) togglePlayPause(song); }}>
                  <PlaybackStateIcon playing={playing} size={17} /> {playing ? "Pause collection" : "Play collection"}
                </button>
                <CuratedPlaylistBookmarkButton playlist={playlist} className="af-pe-icon-action" />
                <button type="button" className="af-pe-icon-action" aria-label="Share playlist" onClick={() => void share()}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6-4m-6 7 6 4"/></svg>
                </button>
              </div>
            </div>
            <div className="af-pe-record">
              <div className="af-pe-record-art">{cover && <img src={cover} alt={playlist.name + " cover"} />}</div>
              <div className="af-pe-record-caption"><span>Audioflume / Collection</span><span>{String(total).padStart(2,"0")} tracks</span></div>
            </div>
          </div>
        </section>
        <div className="af-pe-content">
          <section className="af-pe-track-section" aria-labelledby="af-pe-tracks">
            <div className="af-pe-track-heading">
              <div><p className="af-pe-section-index">01 / THE COLLECTION</p><h2 id="af-pe-tracks">The tracklist<span> / {String(total).padStart(2,"0")}</span></h2></div>
              <div className="af-pe-tools">
                <label className="af-pe-search"><SearchIcon /><input aria-label="Search playlist" placeholder="Find a track" value={search} onChange={e => setSearch(e.target.value)} /></label>
                <select aria-label="Sort tracks" value={sort} onChange={e => setSort(e.target.value as Sort)}><option value="default">Playlist order</option><option value="alphabetical">Alphabetical</option><option value="liked">Liked tracks</option></select>
              </div>
            </div>
            <div className="af-pe-list">
              {visibleSongs.length ? <MusicListShell title={null}>
                {visibleSongs.map((song, index) => <SongCard key={song.id} song={song} isFirst={index === 0} isLast={index === visibleSongs.length - 1} showDivider={index < visibleSongs.length - 1} showEditPointMarkers={showEditPointMarkers} />)}
              </MusicListShell> : <p className="af-pe-empty">{songs.length ? "No matching tracks." : "This playlist has no tracks yet."}</p>}
            </div>
          </section>
          <div className="af-pe-credits"><p className="af-pe-section-index">02 / THE PEOPLE BEHIND THE MUSIC</p><PlaylistContributingArtists songs={songs} /></div>
          <Footer pageGutter={false} showTopBorder={false} />
        </div>
      </>}
      <Toast message={toast} bottomOffset={currentSong ? "88px" : "24px"} />
    </main>
  );
}
