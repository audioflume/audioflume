"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import type { CuratedPlaylist, CuratedPlaylistSong } from "@/lib/curatedPlaylists";
import styles from "./VinylPlaylist.module.css";

function time(value: number) {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function VinylPlayer({ songs }: { songs: CuratedPlaylistSong[] }) {
  const { currentSong, isPlaying, setQueue, togglePlayPause, seekTo } = usePlayer();
  const { currentTime, duration } = usePlayerProgress();
  const playable = songs.filter(song => Boolean(song.audioUrl));
  const song = playable.find(item => item.id === currentSong?.id) ?? playable[0];
  const active = Boolean(song && song.id === currentSong?.id);
  const playing = active && isPlaying;
  const elapsed = active ? currentTime : 0;
  const total = active ? duration : 0;
  const progress = total > 0 ? Math.min(100, Math.max(0, elapsed / total * 100)) : 0;
  const index = playable.findIndex(item => item.id === song?.id);
  function play(item: CuratedPlaylistSong) {
    setQueue(playable);
    togglePlayPause(item);
  }
  return <section className={styles.player} aria-label="Playlist player">
    <div className={styles.now}><span>{active ? "Now playing" : "Ready to play"}</span><strong>{song?.title ?? "No playable tracks"}</strong>{song && <span>{song.artist}</span>}</div>
    <div className={styles.timeline}>
      <span>{time(elapsed)}</span>
      <input type="range" min={0} max={100} step={.1} value={progress} disabled={!active || total <= 0}
        aria-label="Song playback progress" style={{ "--progress": progress + "%" } as CSSProperties}
        onChange={event => song && seekTo(song, Number(event.target.value) / 100, playing)} />
      <span>{time(total)}</span>
    </div>
    <div className={styles.controls}>
      <button type="button" disabled={index <= 0} onClick={() => play(playable[index - 1])} aria-label="Previous song"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 5h2v14H5zM19 5v14L8 12z"/></svg></button>
      <button type="button" className={styles.play} disabled={!song} onClick={() => song && play(song)} aria-label={playing ? "Pause" : "Play"}><PlaybackStateIcon playing={playing} size={15}/></button>
      <button type="button" disabled={index < 0 || index >= playable.length - 1} onClick={() => play(playable[index + 1])} aria-label="Next song"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 5h2v14h-2zM5 5l11 7-11 7z"/></svg></button>
    </div>
  </section>;
}

export default function ExperimentalVinylPlaylistPage() {
  const params = useParams();
  const id = String(params.playlistId || "");
  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const [playlist, setPlaylist] = useState<CuratedPlaylist | null>(null);
  const [songs, setSongs] = useState<CuratedPlaylistSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setPlaylist(null);
    setSongs([]);
    async function load() {
      try {
        const url = "/api/curated-playlists/" + encodeURIComponent(id);
        const [a,b] = await Promise.all([fetch(url,{signal:controller.signal}),fetch(url+"/songs",{signal:controller.signal})]);
        if (!a.ok || !b.ok) throw new Error("Unable to load playlist.");
        const [data,list] = await Promise.all([a.json(),b.json()]);
        if (!Array.isArray(list)) throw new Error("Invalid playlist tracks.");
        if (!controller.signal.aborted) { setPlaylist(data); setSongs(list); }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load playlist.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    if (id) void load();
    return () => controller.abort();
  }, [id]);
  const ordered = useMemo(() => [...songs].sort((a,b) => a.position - b.position),[songs]);
  const cover = playlist?.cover_image_url || playlist?.feature_cover_image_url;
  return <main className={styles.page}>
    {loading ? <p className={styles.status} role="status">Loading playlist…</p> : error || !playlist ? <p className={styles.status} role="alert">{error || "Playlist not found."}</p> :
      <div className={styles.inner}>
        <section className={styles.album}>
          <div className={styles.details}>
            <h1>{playlist.name}</h1>
            <p className={styles.subtitle}>{ordered.length} {ordered.length === 1 ? "song" : "songs"} · Curated selection</p>
            <ol className={styles.tracks}>
              {ordered.map((song,i) => {
                const selected = song.id === currentSong?.id;
                return <li key={song.curated_playlist_song_id}><button type="button" disabled={!song.audioUrl}
                  className={selected ? styles.selected : undefined} aria-current={selected ? "true" : undefined}
                  aria-label={(selected && isPlaying ? "Pause " : "Play ") + song.title + " by " + song.artist}
                  onClick={() => { setQueue(ordered.filter(item => Boolean(item.audioUrl))); togglePlayPause(song); }}>
                  <span className={styles.number}>{i+1}</span><span className={styles.trackTitle}>{song.title}</span><span className={styles.artist}>{song.artist}</span>
                </button></li>;
              })}
            </ol>
            {!ordered.length && <p>No tracks in this playlist.</p>}
          </div>
          <div className={styles.artwork}>
            <div className={styles.cover}>{cover ? <img src={cover} alt={playlist.name}/> : <span>{playlist.name}</span>}</div>
          </div>
        </section>
        <VinylPlayer songs={ordered}/>
      </div>}
  </main>;
}
