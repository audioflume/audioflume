"use client";

import { useAccountSession } from "@/context/AccountSessionContext";
import { requireSongActionAccount } from "@/lib/auth/requireSongActionAccount";

import { useState } from "react";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import { useFavorites } from "@/context/FavoritesContext";
import HeartIcon from "@/components/icons/HeartIcon";
import DownloadIcon from "@/components/icons/DownloadIcon";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import SongLicenseModal from "@/components/SongLicenseModal";
import type { Song } from "@/lib/types";
import miniPlayerStyles from "./CardMiniPlayer.module.css";

export function PlaylistArtworkCaption({ songs }: { songs: Song[] }) {
  const { currentSong } = usePlayer();
  const song = songs.find(item => item.id === currentSong?.id);
  if (!song) return null;
  return <>
    {song.coverArt && <div className="playlist-detail-song-art" style={{ backgroundImage: `url(${JSON.stringify(song.coverArt)})` }} aria-hidden="true" />}
    <div className="playlist-detail-art-caption"><strong>{song.title}</strong><span>{song.artist}</span></div>
  </>;
}

export default function PlaylistArtworkPlayer({ songs }: { songs: Song[] }) {
  const { currentSong, isPlaying, togglePlayPause, seekTo } = usePlayer();
  const { currentTime, duration } = usePlayerProgress();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { isLoaded: accountLoaded, userId } = useAccountSession();
  const [licenseSong, setLicenseSong] = useState<Song | null>(null);
  const playable = songs.filter(song => song.audioUrl);
  const song = playable.find(item => item.id === currentSong?.id) ?? playable[0];
  const active = Boolean(song && song.id === currentSong?.id);
  const playing = active && isPlaying;
  const progress = active && duration > 0 ? Math.min(100, Math.max(0, currentTime / duration * 100)) : 0;
  function skip(direction: number) {
    if (!song || playable.length < 2) return;
    const index = playable.findIndex(item => item.id === song.id);
    togglePlayPause(playable[(index + direction + playable.length) % playable.length]);
  }
  return <div className="playlist-art-player">
    <div className={miniPlayerStyles.miniPlayerListControls}>
      <button type="button" className={miniPlayerStyles.miniPlayerExtraControl} disabled={!song} aria-label="Favorite song" aria-pressed={Boolean(song && isFavorite(song.id))} onClick={() => song && toggleFavorite(song)}><HeartIcon filled={Boolean(song && isFavorite(song.id))} /></button>
      <button type="button" className={miniPlayerStyles.miniPlayerSkip} disabled={playable.length < 2} aria-label="Previous song" data-audio-preload-source={song && playable.length > 1 ? playable[(playable.findIndex(item => item.id === song.id) - 1 + playable.length) % playable.length]?.playbackUrl || undefined : undefined} onClick={() => skip(-1)}><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M5 5h2v14H5zM19 5v14L8 12z" /></svg></button>
      <button type="button" className={miniPlayerStyles.miniPlayerListPlay} disabled={!song} aria-label={playing ? "Pause playlist" : "Play playlist"} data-audio-preload-source={song?.playbackUrl || undefined} onClick={() => song && togglePlayPause(song)}><PlaybackStateIcon playing={playing} size={15} /></button>
      <button type="button" className={miniPlayerStyles.miniPlayerSkip} disabled={playable.length < 2} aria-label="Next song" data-audio-preload-source={song && playable.length > 1 ? playable[(playable.findIndex(item => item.id === song.id) + 1) % playable.length]?.playbackUrl || undefined : undefined} onClick={() => skip(1)}><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M17 5h2v14h-2zM5 5l11 7-11 7z" /></svg></button>
      <button type="button" className={miniPlayerStyles.miniPlayerExtraControl} disabled={!song} aria-label="License song" onClick={() => { if (song && requireSongActionAccount(accountLoaded, userId)) setLicenseSong(song); }}><DownloadIcon size={14.5} /></button>
    </div>
    <input className="playlist-art-progress" type="range" min={0} max={100} step={0.1} value={progress} disabled={!song} aria-label="Song playback progress" onChange={event => song && seekTo(song, Number(event.target.value) / 100, playing)} />
    <span className="playlist-art-count">{songs.length} {songs.length === 1 ? "song" : "songs"}</span>
    {licenseSong && <SongLicenseModal song={licenseSong} onClose={() => setLicenseSong(null)} />}
  </div>;
}
