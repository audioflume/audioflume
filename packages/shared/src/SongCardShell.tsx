"use client";

import type { CSSProperties, ReactNode, Ref } from "react";

type SongCardShellProps = {
  cardRef?: Ref<HTMLElement>;
  className?: string;
  dataSongCardId?: string;
  audioPreloadSource?: string;
  cover: ReactNode;
  trackNumber?: number;
  coverBadge?: ReactNode;
  coverLabel: string;
  playOverlay: ReactNode;
  vocalIndicator?: ReactNode;
  title: ReactNode;
  artist: ReactNode;
  artistLink?: ReactNode;
  stems?: ReactNode;
  waveform?: ReactNode;
  duration?: ReactNode;
  genre?: ReactNode;
  keyMeta?: ReactNode;
  bpmMeta?: ReactNode;
  actions: ReactNode;
  expandedContent?: ReactNode;
  onCoverClick?: () => void;
  onInfoClick?: () => void;
  showDivider?: boolean;
  musicLayout?: boolean;
};

export function SongCardShell({
  cardRef,
  className = "",
  dataSongCardId,
  audioPreloadSource,
  cover,
  trackNumber,
  coverBadge,
  coverLabel,
  playOverlay,
  vocalIndicator,
  title,
  artist,
  artistLink,
  stems,
  waveform,
  duration,
  genre,
  keyMeta,
  bpmMeta,
  actions,
  expandedContent,
  onCoverClick,
  onInfoClick,
  showDivider = true,
  musicLayout = false,
}: SongCardShellProps) {
  const rootClassName = `filmwave-song-card${musicLayout ? " is-music-layout" : ""}${expandedContent ? " has-expanded-content" : ""}${className ? ` ${className}` : ""}`;
  const baseStyle = {
    "--filmwave-song-card-cover-size": musicLayout ? "50px" : "var(--playlist-track-cover-size, 62px)",
    "--filmwave-song-card-min-height": "var(--playlist-track-min-height, 86px)",
    ...(showDivider ? {} : { borderBottom: 0 }),
  } as CSSProperties;
  const expandedStyle: CSSProperties | undefined = expandedContent
    ? {
        ...baseStyle,
        borderTop: 0,
        borderRight: 0,
        borderBottom: showDivider ? "var(--playlist-track-divider, 0)" : 0,
        borderLeft: 0,
        background: "var(--filmwave-song-card-hover-bg)",
        paddingBottom: "calc(var(--filmwave-song-card-padding-y) - 4px)",
      }
    : baseStyle;
  const vocalIndicatorSlotStyle = {
    display: "flex",
    width: 20,
    flex: "0 0 20px",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--filmwave-song-vocal-indicator-color, #9a9a9a)",
    lineHeight: 0,
    marginLeft: -6,
    marginRight: -8,
  } as CSSProperties;

  return (
    <article
      ref={cardRef}
      data-song-card-id={dataSongCardId}
      data-audio-preload-source={audioPreloadSource}
      className={rootClassName}
      style={expandedStyle}
    >
      <style>
        {`.filmwave-song-card .filmwave-song-stems-trigger:hover, .filmwave-song-card .filmwave-song-stems-trigger[aria-expanded="true"] { background: var(--text-primary) !important; color: var(--bg-primary) !important; } .filmwave-song-ai-badge { position: absolute; right: 4px; bottom: 4px; z-index: 2; display: inline-flex; width: 17px; height: 17px; align-items: center; justify-content: center; border-radius: 999px; background: rgba(0, 0, 0, 0.64); color: #fff; pointer-events: auto; box-shadow: 0 5px 14px rgba(0, 0, 0, 0.22); } .filmwave-song-ai-badge svg { width: 12px; height: 12px; }`}
      </style>

      {expandedContent && (
        <style>
          {`.filmwave-song-card.has-expanded-content > .filmwave-song-wave-wrap { flex-basis: 0 !important; } .filmwave-song-card.has-expanded-content .filmwave-song-actions { width: var(--filmwave-song-card-actions-width); flex: 0 0 var(--filmwave-song-card-actions-width); } .filmwave-song-card.has-expanded-content .filmwave-song-stem-card { background: var(--filmwave-song-card-hover-bg); }`}
        </style>
      )}

      {trackNumber !== undefined && (
        <span className="filmwave-song-track-number">{trackNumber}</span>
      )}

      <button
        type="button"
        className="filmwave-song-cover"
        aria-label={coverLabel}
        onClick={onCoverClick}
      >
        {cover}
        {coverBadge}
        <span className="filmwave-song-play-overlay" aria-hidden="true">
          <span className="filmwave-song-play-button">{playOverlay}</span>
        </span>
      </button>

      <span className="filmwave-song-vocal-indicator-slot" style={vocalIndicatorSlotStyle}>
        {vocalIndicator}
      </span>

      {artistLink ? (
        <div className="filmwave-song-info" style={{ cursor: "default" }}>
          <span className="filmwave-song-title">{title}</span>
          <span className="filmwave-song-artist">{artistLink}</span>
        </div>
      ) : (
        <button
          type="button"
          className="filmwave-song-info"
          onClick={onInfoClick}
        >
          <span className="filmwave-song-title">{title}</span>
          <span className="filmwave-song-artist">{artist}</span>
        </button>
      )}

      {musicLayout && genre && (
        <div className="filmwave-song-genre-slot">
          <span className="filmwave-song-genre">{genre}</span>
        </div>
      )}

      {waveform && (
        <div className="filmwave-song-wave-wrap">
          {!musicLayout && <div className="filmwave-song-stems-slot">{stems}</div>}
          <div className="filmwave-song-wave">{waveform}</div>
          {duration && (
            <span className="filmwave-song-duration">{duration}</span>
          )}
        </div>
      )}

      {!musicLayout && genre && (
        <div className="filmwave-song-genre-slot">
          <span className="filmwave-song-genre">{genre}</span>
        </div>
      )}

      {(keyMeta || bpmMeta) && (
        <div className="filmwave-song-key-bpm filmwave-song-meta">
          {keyMeta && <span className="filmwave-song-key">{keyMeta}</span>}
          {bpmMeta && <span className="filmwave-song-bpm">{bpmMeta}</span>}
        </div>
      )}

      <div className="filmwave-song-compact-tail">
        {duration && (
          <span className="filmwave-song-duration filmwave-song-compact-duration">
            {duration}
          </span>
        )}
        <div className="filmwave-song-actions">{actions}</div>
      </div>

      {expandedContent && (
        <div className="filmwave-song-expanded-content">{expandedContent}</div>
      )}
    </article>
  );
}
