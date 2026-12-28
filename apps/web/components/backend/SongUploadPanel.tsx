"use client";

import { useState, type ReactNode } from "react";

export function BackendUploadIllustration() {
  return (
    <span className="filmwave-backend-upload-illustration" aria-hidden="true">
      <svg width="28" height="34" viewBox="0 0 40 48">
        <path d="M4 0h21l11 11v33H4z" className="filmwave-backend-upload-document" />
        <path d="M25 0v11h11" className="filmwave-backend-upload-fold" />
      </svg>
      <span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4m-4.5 4.5L12 4l4.5 4.5M5 20h14" />
        </svg>
      </span>
    </span>
  );
}

export function SongUploadDropzone({
  onBrowse,
  onFiles,
  disabled = false,
  description = "Drag and drop your audio files here",
  help,
}: {
  onBrowse: () => void;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  description?: string;
  help?: string;
}) {
  const [dragging, setDragging] = useState(false);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onBrowse}
      className="filmwave-song-upload-drop"
      data-dragging={dragging && !disabled}
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <BackendUploadIllustration />
      <span className="filmwave-song-upload-copy">
        {description} or <span className="filmwave-song-upload-choose">Choose files</span>
      </span>
      {help ? <span className="filmwave-song-upload-copy">{help}</span> : null}
    </button>
  );
}

export function SongUploadFileRow({
  name,
  detail,
  status,
  progress,
  action,
}: {
  name: string;
  detail: ReactNode;
  status?: string;
  progress?: number;
  action?: ReactNode;
}) {
  return (
    <div className="filmwave-song-upload-row">
      <span className="filmwave-song-upload-row-icon">
        <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M6 2h19l9 9v27H6z" fill="var(--bg-primary)" />
          <path d="M25 2v9h9" className="filmwave-backend-upload-fold" />
          <g transform="translate(11 13) scale(1.125) translate(8 0) scale(1.15 1) translate(-8 0)" fill="currentColor">
            <path d="M6.7 5.2 11.3 4v6.2h-.7V5.65L7.4 6.48v5.02h-.7Z" />
            <ellipse cx="5.95" cy="11.5" rx="1.55" ry="1.05" transform="rotate(-15 5.95 11.5)" />
            <ellipse cx="9.85" cy="10.2" rx="1.55" ry="1.05" transform="rotate(-15 9.85 10.2)" />
          </g>
        </svg>
      </span>
      <div className="filmwave-song-upload-row-content">
        <div className="filmwave-song-upload-row-name" title={name}>{name}</div>
        <div className="filmwave-song-upload-row-detail">{detail}</div>
        {progress !== undefined ? (
          <div className="filmwave-song-upload-progress-line">
            <div
              className="filmwave-song-upload-progress"
              role="progressbar"
              aria-label={`Upload and processing progress for ${name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
            >
              <span style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
            </div>
            <span aria-hidden="true">{Math.round(progress)}%</span>
          </div>
        ) : null}
      </div>
      {status ? <span className="filmwave-song-upload-row-status">{status}</span> : null}
      {action}
    </div>
  );
}

export function songUploadFileSize(file: File) {
  return `${(file.size / 1048576).toFixed(1)} MB`;
}
