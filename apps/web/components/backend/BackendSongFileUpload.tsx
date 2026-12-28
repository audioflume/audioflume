"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import BackendArtworkUpload from "@/components/backend/BackendArtworkUpload";
import { BackendButton, BackendIconButton } from "@/components/backend/BackendControls";
import XIcon from "@/components/icons/XIcon";
import { SongFormSection } from "@/components/backend/SongFormSection";
import { BackendUploadIllustration, SongUploadDropzone, SongUploadFileRow, songUploadFileSize } from "@/components/backend/SongUploadPanel";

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

  const [showStems, setShowStems] = useState(false);
  const hasAudio = Boolean(audioFile || audioExistingLabel);

  const visibleStemLabels = useMemo(
    () => (stemFiles.length > 0 ? stemFiles.map((file) => file.name) : existingStemLabels),
    [existingStemLabels, stemFiles],
  );
  const stemsVisible = showStems || visibleStemLabels.length > 0;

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
    <div className="filmwave-song-file-upload">
      {topAction ? <div className="flex justify-end">{topAction}</div> : null}
      <SongFormSection
        title="Upload File"
        footer={!stemsVisible ? (
          <BackendButton type="button" disabled={disabled} onClick={() => setShowStems(true)}>
            Add stems
          </BackendButton>
        ) : null}
      >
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
      </SongFormSection>

      {stemsVisible ? (
        <section className="relative filmwave-backend-section filmwave-song-form-card">
          <div className="filmwave-song-form-header">
            <h2 className="filmwave-backend-section-title">Stems</h2>
            {visibleStemLabels.length === 0 ? (
              <BackendIconButton
                type="button"
                colorOnly
                className="absolute right-2 top-2"
                disabled={disabled}
                aria-label="Close stems"
                onClick={() => setShowStems(false)}
              >
                <XIcon />
              </BackendIconButton>
            ) : null}
          </div>
          <div className="filmwave-song-form-body">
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
            className="filmwave-song-upload-drop"
          >
            <BackendUploadIllustration />
            <span className="filmwave-song-upload-copy">
              Drag and drop audio stems or <span className="filmwave-song-upload-choose">Choose files</span>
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
          </div>
        </section>
      ) : null}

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
    </div>
  );
}