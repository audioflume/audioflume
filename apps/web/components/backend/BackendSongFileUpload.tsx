"use client";

import {
  useEffect,
  useMemo,
  useRef,
  type ChangeEvent,
  type ReactNode,
} from "react";
import BackendArtworkUpload from "@/components/backend/BackendArtworkUpload";
import { SongUploadDropzone, SongUploadFileRow, songUploadFileSize } from "@/components/backend/SongUploadPanel";

function fileKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

type BackendSongFileUploadProps = {
  audioFile: File | null;
  onAudioFileChange: (file: File | null) => void;
  audioExistingLabel?: string;
  audioStatus?: string;
  audioStatusBusy?: boolean;
  audioWorkStatus?: string;
  audioProgress?: number;
  stemFiles: File[];
  onStemFilesChange: (files: File[]) => void;
  existingStemLabels?: string[];
  onClearExistingStems?: () => void;
  artworkFile: File | null;
  artworkPreviewUrl: string | null;
  onArtworkFileChange: (file: File | null) => void;
  onRemoveArtwork: () => void;
  artworkTitle?: string;
  artworkActionLabel?: string;
  artworkDisabled?: boolean;
  artworkHelp?: string;
  artworkFooter?: ReactNode;
  topAction?: ReactNode;
  disabled?: boolean;
};

export default function BackendSongFileUpload({
  audioFile,
  onAudioFileChange,
  audioExistingLabel = "",
  audioStatus = "",
  audioStatusBusy = false,
  audioWorkStatus,
  audioProgress,
  stemFiles,
  onStemFilesChange,
  existingStemLabels = [],
  onClearExistingStems,
  artworkFile,
  artworkPreviewUrl,
  onArtworkFileChange,
  onRemoveArtwork,
  artworkTitle = "Cover image",
  artworkDisabled = false,
  artworkHelp = "Click the preview or choose a new image to replace it.",
  artworkFooter,
  topAction,
  disabled = false,
}: BackendSongFileUploadProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const stemsInputRef = useRef<HTMLInputElement | null>(null);

  const hasAudio = Boolean(audioFile || audioExistingLabel);

  const visibleStemLabels = useMemo(
    () => (stemFiles.length > 0 ? stemFiles.map((file) => file.name) : existingStemLabels),
    [existingStemLabels, stemFiles],
  );

  useEffect(() => {
    if (!audioFile && audioInputRef.current) audioInputRef.current.value = "";
  }, [audioFile]);

  useEffect(() => {
    if (stemFiles.length === 0 && stemsInputRef.current) {
      stemsInputRef.current.value = "";
    }
  }, [stemFiles.length]);

  function appendStemFiles(incoming: File[]) {
    const seen = new Set<string>();
    const next = [...stemFiles, ...incoming].filter((file) => {
      const key = fileKey(file);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    onStemFilesChange(next);
  }

  function handleStemInput(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.target.files ?? []);
    if (incoming.length > 0) appendStemFiles(incoming);
    event.target.value = "";
  }

  function removeStem(index: number) {
    onStemFilesChange(stemFiles.filter((_, fileIndex) => fileIndex !== index));
  }

  return (
    <div className="grid gap-4">
      {topAction ? <div className="flex justify-end">{topAction}</div> : null}
      <section className="filmwave-backend-section filmwave-song-form-card filmwave-song-upload-panel">
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          disabled={disabled}
          className="hidden"
          onChange={(event) => onAudioFileChange(event.target.files?.[0] ?? null)}
        />

        <SongUploadDropzone
          disabled={disabled || audioStatusBusy}
          onBrowse={() => audioInputRef.current?.click()}
          onFiles={(files) => {
            const file = files.find((item) => item.type.startsWith("audio/"));
            if (file) onAudioFileChange(file);
          }}
          description="Drag and drop your audio file here"
          help={hasAudio ? "Choose a new master audio file to replace the current one" : undefined}
        />

        {hasAudio ? (
          <div className="filmwave-song-upload-list">
            <h3 className="filmwave-song-upload-list-title">Selected files</h3>
            {hasAudio ? (
              <SongUploadFileRow
                name={audioFile?.name || audioExistingLabel}
                detail={audioWorkStatus || audioStatus || (audioFile ? `Master audio · ${songUploadFileSize(audioFile)}` : "Master audio")}
                status={audioWorkStatus ? "Processing" : audioStatusBusy ? (/^uploading/i.test(audioStatus) ? "Processing" : "Analyzing") : audioStatus && /^(generated|re-generated)\s/i.test(audioStatus) ? "Ready" : audioFile ? "Selected" : "Current"}
                progress={audioStatusBusy || audioWorkStatus ? audioProgress ?? 0 : undefined}
                action={audioFile ? (
                  <button type="button" disabled={disabled || audioStatusBusy} onClick={() => onAudioFileChange(null)} className="text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--danger)] disabled:opacity-50">Remove</button>
                ) : null}
              />
            ) : null}

          </div>
        ) : null}
      </section>

      <BackendArtworkUpload
        file={artworkFile}
        previewUrl={artworkPreviewUrl}
        onFileChange={onArtworkFileChange}
        onRemove={onRemoveArtwork}
        disabled={disabled || artworkDisabled}
        title={artworkTitle}
        help={artworkHelp}
        footer={artworkFooter}
      />

      <section className="filmwave-backend-section filmwave-song-form-card p-5">
        <h2 className="mb-3 font-[family-name:var(--font-aktiv-grotesk)] text-base font-medium leading-6 tracking-[-0.03em] text-[var(--text-primary)]">
          Stems
        </h2>
        <input
          ref={stemsInputRef}
          type="file"
          accept="audio/*"
          multiple
          disabled={disabled}
          className="hidden"
          onChange={handleStemInput}
        />

        <button
          type="button"
          disabled={disabled}
          onClick={() => stemsInputRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (disabled) return;
            const files = Array.from(event.dataTransfer.files).filter((file) => file.type.startsWith("audio/"));
            if (files.length) appendStemFiles(files);
          }}
          className="group flex min-h-[88px] w-full cursor-pointer items-center justify-center gap-4 rounded-[3px] border-[1.25px] border-dashed border-[var(--border)] bg-[var(--bg-secondary)] p-5 text-left transition hover:border-[var(--border-hover)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--bg-tertiary)] text-[var(--text-muted)]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M12 16V4m-4.5 4.5L12 4l4.5 4.5M5 20h14" /></svg>
          </span>
          <span>
            <span className="block text-xs font-medium text-[var(--text-primary)]">Drop stems here</span>
            <span className="mt-1 block text-[11px] leading-4 text-[var(--text-secondary)]">Click to browse or drag and drop audio stems.</span>
          </span>
        </button>
        {visibleStemLabels.length > 0 ? (
          <div className="filmwave-song-upload-list">
            {visibleStemLabels.map((label, index) => (
              <SongUploadFileRow
                key={`${label}-${index}`}
                name={label}
                detail={stemFiles[index] ? `Stem · ${songUploadFileSize(stemFiles[index])}` : "Current stem"}
                status={stemFiles.length > 0 ? "Selected" : "Current"}
                action={stemFiles.length > 0 ? (
                  <button type="button" disabled={disabled} onClick={() => removeStem(index)} aria-label={`Remove ${label}`} className="text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--danger)] disabled:opacity-50">Remove</button>
                ) : null}
              />
            ))}
            {stemFiles.length === 0 && existingStemLabels.length > 0 && onClearExistingStems ? (
              <button type="button" disabled={disabled} onClick={onClearExistingStems} className="justify-self-end text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--danger)] disabled:opacity-50">Remove existing stems</button>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}