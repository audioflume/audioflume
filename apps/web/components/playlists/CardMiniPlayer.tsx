"use client";

import { useAccountSession } from "@/context/AccountSessionContext";
import { requireSongActionAccount } from "@/lib/auth/requireSongActionAccount";

import { useState, type CSSProperties } from "react";
import XIcon from "@/components/icons/XIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import PauseIcon from "@/components/icons/PauseIcon";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import HeartIcon from "@/components/icons/HeartIcon";
import DownloadIcon from "@/components/icons/DownloadIcon";
import SongLicenseModal from "@/components/SongLicenseModal";
import { useFavorites } from "@/context/FavoritesContext";
import { usePlayerProgress } from "@/context/PlayerContext";
import type { Song } from "@/lib/types";
import styles from "./CardMiniPlayer.module.css";

function formatPreviewDuration(seconds: number | undefined) {
  if (!Number.isFinite(seconds) || !seconds || seconds <= 0) return "—";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

export default function CardMiniPlayer({
  artistName,
  trackCount,
  songs,
  currentSongId,
  isPlaying,
  onPlay,
  onSeek,
  onClose,
  discoverPlaybackIcon = true,
  wideHero = false,
}: {
  artistName: string;
  trackCount: number;
  songs: Song[];
  currentSongId?: string;
  isPlaying?: boolean;
  onPlay?: (song: Song) => void;
  onSeek?: (song: Song, progress: number) => void;
  onClose?: () => void;
  discoverPlaybackIcon?: boolean;
  wideHero?: boolean;
}) {
  const { currentTime, duration } = usePlayerProgress();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { isLoaded: accountLoaded, userId } = useAccountSession();
  const [previewIndex, setPreviewIndex] = useState(0);
  const [licenseSong, setLicenseSong] = useState<Song | null>(null);
  const previews = songs;
  const index = Math.min(previewIndex, Math.max(0, previews.length - 1));
  const activeSongIndex = previews.findIndex((preview) => preview.id === currentSongId);
  const listIndex = activeSongIndex >= 0 ? activeSongIndex : index;
  const listSong = previews[listIndex];
  const listPlaying = Boolean(listSong && currentSongId === listSong.id && isPlaying);
  const listProgress = listSong && currentSongId === listSong.id && duration > 0
    ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
    : 0;
  const listElapsed = listSong && currentSongId === listSong.id ? currentTime : 0;
  const listDuration = listSong && currentSongId === listSong.id && duration > 0 ? duration : listSong?.duration;

  return (
    <div className={styles.miniPlayerContainer}>
    <div className={`${styles.miniPlayer}${wideHero ? ` ${styles.miniPlayerWideHero}` : ""}`} aria-label={`Preview music by ${artistName}`}>
      {onClose ? (
        <button
          type="button"
          className={styles.miniPlayerClose}
          aria-label={`Close ${artistName} song preview`}
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        >
          <XIcon size={18} strokeWidth={1.4} />
        </button>
      ) : null}
      <div className={styles.miniPlayerArt}>
        {listSong?.coverArt ? <img src={listSong.coverArt} alt="" draggable={false} /> : null}
      </div>
      <div className={styles.miniPlayerSongInfo}>
        <span className={styles.miniPlayerSongTitle}>{listSong?.title ?? "No preview available"}</span>
        <span className={styles.miniPlayerSongArtist}>{listSong?.artist || artistName}</span>
      </div>
      <div className={styles.miniPlayerScrubber}>
        <input
          type="range"
          className={styles.miniPlayerListProgress}
          min={0}
          max={100}
          step={0.1}
          value={listProgress}
          style={{ "--mini-player-progress": `${listProgress}%` } as CSSProperties}
          disabled={!listSong}
          aria-label={listSong ? `Seek within ${listSong.title}` : "No song to seek"}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            event.stopPropagation();
            if (listSong) onSeek?.(listSong, Number(event.target.value) / 100);
          }}
        />
        <div className={styles.miniPlayerTimes}>
          <span>{formatPreviewDuration(listElapsed) === "—" ? "0:00" : formatPreviewDuration(listElapsed)}</span>
          <span>{formatPreviewDuration(listDuration)}</span>
        </div>
      </div>
      <div className={styles.miniPlayerCompactSongs} aria-label={`Songs by ${artistName}`} tabIndex={0}>
        {Array.from({ length: Math.max(3, Math.ceil(songs.length / 3)) }, (_, groupIndex) => (
          <div className={styles.miniPlayerCompactPage} key={groupIndex}>
            {Array.from({ length: 3 }, (_, rowIndex) => {
              const songIndex = groupIndex * 3 + rowIndex;
              const previewSong = songs[songIndex];
              if (!previewSong) {
                return (
                  <div className={`${styles.miniPlayerCompactRow} ${styles.miniPlayerCompactPlaceholder}`} key={`preview-${songIndex}`}>
                    <span className={styles.miniPlayerCompactCover} />
                    <span className={styles.miniPlayerCompactTitle}>Preview track {songIndex + 1}</span>
                    <PlayIconSmall size={12} />
                  </div>
                );
              }
              const active = currentSongId === previewSong.id;
              return (
                <div className={styles.miniPlayerCompactRow} key={previewSong.id}>
                  <button
                    type="button"
                    className={styles.miniPlayerCompactPlayTarget}
                    aria-current={active ? "true" : undefined}
                    aria-label={`${active && isPlaying ? "Pause" : "Play"} ${previewSong.title}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setPreviewIndex(songIndex);
                      onPlay?.(previewSong);
                    }}
                  >
                    <span className={styles.miniPlayerCompactCover}>
                      {previewSong.coverArt ? <img src={previewSong.coverArt} alt="" draggable={false} /> : null}
                    </span>
                    <span className={styles.miniPlayerCompactTitle}>{previewSong.title}</span>
                    {wideHero ? <span className={styles.miniPlayerCompactArtist}>{previewSong.artist || artistName}</span> : null}
                    <span className={styles.miniPlayerCompactDuration}>{formatPreviewDuration(previewSong.duration)}</span>
                    {discoverPlaybackIcon ? <PlaybackStateIcon playing={Boolean(active && isPlaying)} size={12} /> : active && isPlaying ? <PauseIcon size={12} /> : <PlayIconSmall size={12} />}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className={styles.miniPlayerListFooter}>
        <div className={styles.miniPlayerListControls}>
          <button
            type="button"
            className={styles.miniPlayerExtraControl}
            aria-label={listSong && isFavorite(listSong.id) ? `Remove ${listSong.title} from favorites` : listSong ? `Favorite ${listSong.title}` : "No song to favorite"}
            aria-pressed={Boolean(listSong && isFavorite(listSong.id))}
            disabled={!listSong}
            onClick={(event) => {
              event.stopPropagation();
              if (listSong) toggleFavorite(listSong);
            }}
          >
            <HeartIcon filled={Boolean(listSong && isFavorite(listSong.id))} />
          </button>
          <button
            type="button"
            className={styles.miniPlayerSkip}
            aria-label={`Previous song from ${artistName}`}
            disabled={previews.length < 2}
            onClick={(event) => {
              event.stopPropagation();
              const nextIndex = (listIndex - 1 + previews.length) % previews.length;
              setPreviewIndex(nextIndex);
              onPlay?.(previews[nextIndex]);
            }}
          >
            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
              <path d="M5 5h2v14H5zM19 5v14L8 12z" />
            </svg>
          </button>
          <button
            type="button"
            className={styles.miniPlayerListPlay}
            aria-label={listSong ? `${listPlaying ? "Pause" : "Play"} ${listSong.title}` : "No preview available"}
            disabled={!listSong}
            onClick={(event) => {
              event.stopPropagation();
              if (listSong) onPlay?.(listSong);
            }}
          >
            {discoverPlaybackIcon ? <PlaybackStateIcon playing={listPlaying} size={15} /> : listPlaying ? <PauseIcon size={15} /> : <PlayIconSmall size={15} />}
          </button>
          <button
            type="button"
            className={styles.miniPlayerSkip}
            aria-label={`Next song from ${artistName}`}
            disabled={previews.length < 2}
            onClick={(event) => {
              event.stopPropagation();
              const nextIndex = (listIndex + 1) % previews.length;
              setPreviewIndex(nextIndex);
              onPlay?.(previews[nextIndex]);
            }}
          >
            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
              <path d="M17 5h2v14h-2zM5 5l11 7-11 7z" />
            </svg>
          </button>
          <button
            type="button"
            className={styles.miniPlayerExtraControl}
            aria-label={listSong ? `License ${listSong.title}` : "No song to license"}
            disabled={!listSong}
            onClick={(event) => {
              event.stopPropagation();
              if (listSong && requireSongActionAccount(accountLoaded, userId)) setLicenseSong(listSong);
            }}
          >
            <DownloadIcon size={14.5} />
          </button>
        </div>
        <span className={styles.miniPlayerListCount}>{trackCount} {trackCount === 1 ? "song" : "songs"}</span>
      </div>
    </div>
    {licenseSong && <SongLicenseModal song={licenseSong} onClose={() => setLicenseSong(null)} />}
    </div>
  );
}

