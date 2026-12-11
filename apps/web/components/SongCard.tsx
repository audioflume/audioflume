"use client";

import { requireSongActionAccount } from "@/lib/auth/requireSongActionAccount";

import { useEffect, useRef, useState } from "react";
import {
  usePlayer,
  useIsCurrentSong,
  useIsCurrentSongPlaying,
  useHasCurrentSong,
} from "@/context/PlayerContext";
import { useFavorites } from "@/context/FavoritesContext";
import { useAccountSession } from "@/context/AccountSessionContext";
import { useUserPreferences } from "@/context/UserPreferencesContext";
import { usePlaylists } from "@/hooks/usePlaylists";
import {
  getSongStemsFromRecord,
  SongCardShell,
  SongActionButton,
  SongCardStemsSlot,
} from "@filmwave/shared";
import Waveform from "./Waveform";
import Image from "next/image";
import Link from "next/link";
import type { Song } from "@/lib/types";
import SongMoreDropdown from "@/components/SongMoreDropdown";
import AddToPlaylistModal from "@/components/AddToPlaylistModal";
import AddToProjectModal from "@/components/AddToProjectModal";
import CreatePlaylistModal from "@/components/CreatePlaylistModal";
import ShortenTrackModal from "@/components/ShortenTrackModal";
import PremiumLabel from "@/components/PremiumLabel";
import HeartIcon from "@/components/icons/HeartIcon";
import DownloadIcon from "@/components/icons/DownloadIcon";
import FolderIcon from "@/components/icons/FolderIcon";
import SongLicenseModal from "@/components/SongLicenseModal";
import NoVocalsIcon from "@/components/icons/NoVocalsIcon";
import PauseIcon from "@/components/icons/PauseIcon";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import IconButton from "@/components/IconButton";
import { squareButtonClass } from "@/components/uiClasses";

function AiGeneratedIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8.4 3.8L9.7 7.1L13 8.4L9.7 9.7L8.4 13L7.1 9.7L3.8 8.4L7.1 7.1L8.4 3.8Z" fill="currentColor" />
      <path d="M15.6 10.8L16.7 13.3L19.2 14.4L16.7 15.5L15.6 18L14.5 15.5L12 14.4L14.5 13.3L15.6 10.8Z" fill="currentColor" />
    </svg>
  );
}

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function isNoVocalsLabel(value: string) {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  return (
    normalized.includes("instrumental") ||
    normalized.includes("no vocals") ||
    normalized.includes("no vocal") ||
    normalized.includes("no voice")
  );
}

function isInstrumentalSong(song: Song) {
  if (song.instrumental) return true;

  return song.vocals.some(isNoVocalsLabel);
}

export default function SongCard({
  song,
  playbackQueue,
  playlistId,
  projectId,
  highlightedEditPointTypes = [],
  showEditPointMarkers: showEditPointMarkersProp,
  showDivider = true,
  trackNumber,
  showDuration = true,
  showPlaybackStateIcon = true,
  playlistCompact = false,
  musicLayout = false,
  showWideMusicMeta = false,
  onRemoveFromPlaylist,
  onRemoveFromProject,
}: {
  song: Song;
  playbackQueue?: Song[];
  isFirst?: boolean;
  isLast?: boolean;
  playlistId?: string;
  projectId?: string;
  highlightedEditPointTypes?: string[];
  showEditPointMarkers?: boolean;
  showDivider?: boolean;
  trackNumber?: number;
  showDuration?: boolean;
  showPlaybackStateIcon?: boolean;
  playlistCompact?: boolean;
  musicLayout?: boolean;
  showWideMusicMeta?: boolean;
  onRemoveFromPlaylist?: (songId: string) => void;
  onRemoveFromProject?: (songId: string) => void;
}) {
  const isCurrentSong = useIsCurrentSong(song.id);
  const actuallyPlaying = useIsCurrentSongPlaying(song.id);
  const playerVisible = useHasCurrentSong();
  const { togglePlayPause, setQueue } = usePlayer();

  function playFromCard() {
    if (playbackQueue) setQueue(playbackQueue);
    togglePlayPause(song);
  }

  const { isFavorite, toggleFavorite } = useFavorites();
  const { userId, isLoaded: accountLoaded } = useAccountSession();
  const { showEditPointMarkers: userPreferenceShowEditPointMarkers } = useUserPreferences();
  const showEditPointMarkers = showEditPointMarkersProp ?? userPreferenceShowEditPointMarkers;
  const { playlists, setPlaylists } = usePlaylists();

  const [cardWidth, setCardWidth] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [stemsOpen, setStemsOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [shortenTrackOpen, setShortenTrackOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistCoverPreview, setNewPlaylistCoverPreview] = useState<string | null>(null);
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const displayIcon = showPlaybackStateIcon ? (
    <PlaybackStateIcon playing={actuallyPlaying} size={15} />
  ) : actuallyPlaying ? (
    <PauseIcon size={15} />
  ) : (
    <PlayIconSmall size={15} />
  );
  const visibleGenres = song.genres.slice(0, 2);
  const showGenreSlot = cardWidth > 1080;
  const showKeyMeta = musicLayout ? showWideMusicMeta && cardWidth >= 1300 : cardWidth > 700;
  const showBpmMeta = musicLayout ? showWideMusicMeta && cardWidth >= 1300 : cardWidth > 820;
  const stems = getSongStemsFromRecord(song);
  const favorited = isFavorite(song.id);
  const durationLabel = formatDuration(song.duration);
  const showNoVocalsIcon = isInstrumentalSong(song);
  const isPremium = song.licenseType === "premium";

  async function handleCreatePlaylist() {
    if (!newPlaylistName.trim() || isCreatingPlaylist) return;
    setIsCreatingPlaylist(true);
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newPlaylistName,
          cover_image_url: newPlaylistCoverPreview,
          position: playlists.length,
        }),
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (!res.ok) {
        console.error("Failed to create playlist:", data || res.statusText);
        return;
      }
      if (data) setPlaylists((current) => [...current, data]);
      setNewPlaylistName("");
      setNewPlaylistCoverPreview(null);
      setCreatePlaylistOpen(false);
    } finally {
      setIsCreatingPlaylist(false);
    }
  }

  async function handleRemoveFromPlaylist() {
    if (!playlistId || !onRemoveFromPlaylist) return;
    const res = await fetch(
      `/api/playlists/${encodeURIComponent(playlistId)}/songs/${encodeURIComponent(song.id)}`,
      { method: "DELETE" },
    );
    if (!res.ok) {
      console.error("Failed to remove song from playlist");
      return;
    }
    onRemoveFromPlaylist(song.id);
    setMoreOpen(false);
  }

  async function handleRemoveFromProject() {
    if (!projectId || !onRemoveFromProject) return;
    const res = await fetch(`/api/songs/${encodeURIComponent(song.id)}/projects`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: Number(projectId), selected: false }),
    });
    if (!res.ok) {
      console.error("Failed to remove song from project");
      return;
    }
    onRemoveFromProject(song.id);
    setMoreOpen(false);
  }


  const coverArtUrl =
    typeof song.coverArt === "string" && song.coverArt.trim()
      ? song.coverArt
      : null;

  useEffect(() => {
    if (!cardRef.current) return;
    const ro = new ResizeObserver((entries) => {
      setCardWidth(entries[0].contentRect.width);
    });
    ro.observe(cardRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      {playlistCompact ? (
        <article ref={cardRef} data-audio-preload-source={song.playbackUrl || undefined} data-song-card-id={song.id} className={`playlist-track-row${isCurrentSong ? " is-current" : ""}`}>
          <button type="button" className="playlist-track-cover" aria-label={actuallyPlaying ? "Pause song" : "Play song"} onClick={playFromCard}>
            {coverArtUrl && <Image src={coverArtUrl} alt="" fill sizes="30px" className="object-cover" />}
          </button>
          <button type="button" className="playlist-track-name" onClick={playFromCard}>{song.title}{isPremium ? <PremiumLabel /> : null}</button>
          <span className="playlist-track-artist">{song.artistSlug ? <Link href={`/artists/${song.artistSlug}`}>{song.artist}</Link> : song.artist}</span>
          <button type="button" className="playlist-track-license" onClick={() => { if (requireSongActionAccount(accountLoaded, userId)) setLicenseOpen(true); }}>License <DownloadIcon size={13} strokeWidth={1.8} strokeColor="color-mix(in srgb, var(--text-primary) 48%, var(--bg-primary))" /></button>
          <div className="playlist-track-extras">
            <IconButton label={favorited ? "Remove song from favorites" : "Favorite song"} active={favorited} onClick={() => toggleFavorite(song)}><HeartIcon filled={favorited} /></IconButton>
            <SongCardStemsSlot stems={stems} open={stemsOpen} onOpenChange={setStemsOpen} />
          </div>
          <span className="playlist-track-duration">{durationLabel}</span>
          <button type="button" className="playlist-track-play" aria-label={actuallyPlaying ? "Pause song" : "Play song"} onClick={playFromCard}><PlaybackStateIcon playing={actuallyPlaying} size={16} /></button>
        </article>
      ) : <SongCardShell
        cardRef={cardRef}
        dataSongCardId={song.id}
        audioPreloadSource={song.playbackUrl || undefined}
        musicLayout={musicLayout}
        className={`group w-full scroll-mt-48 scroll-mb-40 transition-colors${
          isCurrentSong ? " is-current" : ""
        }${trackNumber !== undefined && actuallyPlaying ? " is-track-playing" : ""}`}
        coverLabel={actuallyPlaying ? "Pause song" : "Play song"}
        onCoverClick={playFromCard}
        cover={
          coverArtUrl ? (
            <Image src={coverArtUrl} alt={song.title} fill sizes={musicLayout ? "50px" : "62px"} className="object-cover" />
          ) : (
            <div className={`${musicLayout ? "h-[50px] w-[50px]" : "h-[62px] w-[62px]"} bg-[var(--bg-hover)]`} />
          )
        }
        coverBadge={
          song.aiGenerated ? (
            <span className="filmwave-song-ai-badge" aria-label="Made with AI" title="Made with AI">
              <AiGeneratedIcon />
            </span>
          ) : null
        }
        playOverlay={displayIcon}
        vocalIndicator={
          showNoVocalsIcon ? (
            <NoVocalsIcon className="filmwave-song-no-vocals-icon" strokeWidth={musicLayout ? 0.975 : undefined} nonScalingStroke={musicLayout} />
          ) : null
        }
        title={
          <span className="flex w-full min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate">{song.title}</span>
            {isPremium ? <PremiumLabel /> : null}
          </span>
        }
        artist={song.artist}
        artistLink={
          song.artistSlug ? (
            <Link
              href={`/artists/${song.artistSlug}`}
              className="cursor-pointer text-inherit no-underline underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
            >
              {song.artist}
            </Link>
          ) : undefined
        }
        stems={
          <SongCardStemsSlot
            stems={stems}
            open={stemsOpen}
            onOpenChange={setStemsOpen}
          />
        }
        waveform={
          <Waveform
            song={song}
            playbackQueue={playbackQueue}
            highlightedEditPointTypes={highlightedEditPointTypes}
            showEditPointMarkers={showEditPointMarkers}
          />
        }
        duration={showDuration ? durationLabel : null}
        genre={showGenreSlot ? (visibleGenres.length > 0 ? visibleGenres.join(", ") : "") : null}
        keyMeta={showKeyMeta ? song.key || "—" : null}
        bpmMeta={showBpmMeta ? (song.bpm ? `${song.bpm} BPM` : "—") : null}
        showDivider={showDivider}
        trackNumber={trackNumber}
        actions={
          <>
            {musicLayout ? (
              <>
              <SongActionButton label="Find similar" className="audioflume-music-song-similar" title="Find similar" onClick={(event) => { if (event.detail > 0) event.currentTarget.blur(); window.dispatchEvent(new CustomEvent("audioflume:find-similar-song", { detail: song })); }}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="8" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} />
                  <circle cx="16" cy="12" r="6.75" stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} />
                </svg>
              </SongActionButton>
              <SongActionButton
                label={favorited ? "Remove song from favorites" : "Favorite song"}
                title={favorited ? "Remove from favorites" : "Add to favorites"}
                active={favorited}
                activeMode="plain-icon"
                onClick={() => {
                  if (!accountLoaded) return;
                  if (!userId) {
                    const link = document.createElement("a");
                    link.href = "/sign-in?redirect_url=" + encodeURIComponent(window.location.pathname + window.location.search);
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    return;
                  }
                  toggleFavorite(song);
                }}
              >
                <HeartIcon filled={favorited} strokeWidth={1.35} nonScalingStroke />
              </SongActionButton>
              <div className={`audioflume-music-add-actions${playlistModalOpen || projectModalOpen ? " is-modal-open" : ""}`}>
              <SongActionButton label="Add to playlist" title="Add to playlist" onClick={(event) => { if (event.detail > 0) event.currentTarget.blur(); setPlaylistModalOpen(true); }}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} strokeLinecap="round" />
                </svg>
              </SongActionButton>
                <div className="audioflume-music-project-reveal">
                  <SongActionButton label="Add to project" title="Add to project" onClick={(event) => { if (event.detail > 0) event.currentTarget.blur(); setProjectModalOpen(true); }}>
                    <FolderIcon size={18} strokeWidth={1.8} />
                  </SongActionButton>
                </div>
              </div>
              <a
                href={accountLoaded && userId ? song.audioUrl || undefined : undefined}
                download={song.title || "audioflume-song"}
                target="_blank"
                rel="noreferrer"
                aria-disabled={!song.audioUrl}
                aria-label="Download song"
                title="Download song"
                className={("audioflume-music-song-download " + squareButtonClass).replace("font-medium", "font-normal").replace("text-xs", "text-[.6875rem]").replace("text-[var(--text-secondary)]", "text-[var(--audioflume-download-color,var(--text-secondary))]").replace("hover:bg-[var(--bg-hover)]", "hover:bg-[var(--audioflume-download-hover-background,var(--bg-hover))]").replace("hover:text-[var(--text-primary)]", "hover:text-[var(--text-primary)] hover:border-[var(--audioflume-download-hover-border,var(--border))]")}
                onClick={event => { if (!requireSongActionAccount(accountLoaded, userId) || !song.audioUrl) event.preventDefault(); }}
              >
                <DownloadIcon size={13} strokeWidth={1.8} strokeColor="var(--audioflume-download-icon-color, color-mix(in srgb, var(--text-primary) 48%, var(--bg-primary)))" />
                <span>Download</span>
              </a>
              </>
            ) : <>
            <IconButton
              label={favorited ? "Remove song from favorites" : "Favorite song"}
              active={favorited}
              onClick={() => toggleFavorite(song)}
            >
              <HeartIcon filled={favorited} />
            </IconButton>

            <SongMoreDropdown
              open={moreOpen}
              onOpenChange={setMoreOpen}
              onAddToPlaylist={() => setPlaylistModalOpen(true)}
              onAddToProject={() => setProjectModalOpen(true)}
              onShortenTrack={() => setShortenTrackOpen(true)}
              onCreatePlaylist={() => setCreatePlaylistOpen(true)}
              onRemoveFromPlaylist={playlistId ? handleRemoveFromPlaylist : undefined}
              onRemoveFromProject={projectId ? handleRemoveFromProject : undefined}
              collisionPadding={{
                top: 163,
                right: 16,
                bottom: playerVisible ? 85 : 13,
                left: 16,
              }}
            />
            </>}

            <button
              type="button"
              aria-label="License song"
              onClick={() => { if (requireSongActionAccount(accountLoaded, userId)) setLicenseOpen(true); }}
              className="ml-2 inline-flex h-7 cursor-pointer items-center justify-center gap-2 rounded-none bg-[var(--text-primary)] px-3 text-[.6875rem] font-normal leading-none text-[var(--bg-primary)] transition hover:opacity-80"
            >
              <span>License</span>
              {!musicLayout && <DownloadIcon size={13} strokeWidth={1.8} />}
            </button>
          </>
        }
      />}

      {licenseOpen && <SongLicenseModal song={song} onClose={() => setLicenseOpen(false)} />}

      {playlistModalOpen && (
        <AddToPlaylistModal
          isOpen={playlistModalOpen}
          song={song}
          onClose={() => setPlaylistModalOpen(false)}
        />
      )}

      {projectModalOpen && (
        <AddToProjectModal
          isOpen={projectModalOpen}
          song={song}
          onClose={() => setProjectModalOpen(false)}
        />
      )}

      {shortenTrackOpen && (
        <ShortenTrackModal
          isOpen={shortenTrackOpen}
          song={song}
          onClose={() => setShortenTrackOpen(false)}
        />
      )}

      {createPlaylistOpen && (
        <CreatePlaylistModal
          isOpen={createPlaylistOpen}
          name={newPlaylistName}
          coverPreview={newPlaylistCoverPreview}
          isCreating={isCreatingPlaylist}
          onNameChange={setNewPlaylistName}
          onCoverPreviewChange={setNewPlaylistCoverPreview}
          onCreate={handleCreatePlaylist}
          onClose={() => {
            if (isCreatingPlaylist) return;
            setNewPlaylistName("");
            setNewPlaylistCoverPreview(null);
            setCreatePlaylistOpen(false);
          }}
        />
      )}
    </>
  );
}
