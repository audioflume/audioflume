"use client";

import { useState, type ReactNode } from "react";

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
    <div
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
      <span className="filmwave-song-upload-cloud">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 16.2A4.5 4.5 0 0 0 18 8h-1.26A7 7 0 1 0 4 15.71" />
          <path d="M12 12v10m-4-6 4-4 4 4" />
        </svg>
      </span>
      <h2 className="filmwave-song-upload-title">Add your music</h2>
      <p className="filmwave-song-upload-copy">{description}</p>
      <button type="button" disabled={disabled} onClick={onBrowse} className="filmwave-song-upload-browse">Browse files</button>
      {help ? <p className="filmwave-song-upload-copy">{help}</p> : null}
    </div>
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
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4" />
        </svg>
      </span>
      <div className="filmwave-song-upload-row-content">
        <div className="filmwave-song-upload-row-name" title={name}>{name}</div>
        <div className="filmwave-song-upload-row-detail">{detail}</div>
        {progress !== undefined ? (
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
