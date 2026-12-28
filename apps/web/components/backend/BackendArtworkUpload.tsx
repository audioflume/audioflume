"use client";

import { useEffect, useRef, type DragEvent, type ReactNode } from "react";
import {
  MediaImageChangeOverlay,
  MediaImageRemoveButton,
  MediaImageUploadOverlay,
} from "@/components/MediaImageOverlayControls";
import { BackendUploadIllustration } from "@/components/backend/SongUploadPanel";

type BackendArtworkUploadProps = {
  file?: File | null;
  previewUrl: string | null;
  onFileChange: (file: File | null) => void;
  onRemove?: () => void;
  disabled?: boolean;
  required?: boolean;
  title?: string;
  dropTitle?: string;
  dropDescription?: string;
  help?: string;
  footer?: ReactNode;
  variant?: "song" | "compact";
  compactSize?: number;
  compactChooseButton?: boolean;
  titleBelowPreview?: boolean;
  titleBelowPreviewClassName?: string;
  allowRemove?: boolean;
};

export default function BackendArtworkUpload({
  file = null,
  previewUrl,
  onFileChange,
  onRemove,
  disabled = false,
  required = false,
  title = "Cover image",
  dropTitle = "Drop image here",
  dropDescription = "Click to upload a song cover.",
  help = "Click the preview or choose a new image to replace it.",
  footer,
  variant = "song",
  compactSize = 112,
  compactChooseButton = false,
  titleBelowPreview = false,
  titleBelowPreviewClassName = "text-xs font-medium text-[var(--text-secondary)]",
  allowRemove = true,
}: BackendArtworkUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!file && inputRef.current) inputRef.current.value = "";
  }, [file]);

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    if (disabled) return;
    const nextFile = Array.from(event.dataTransfer.files).find((item) =>
      item.type.startsWith("image/"),
    );
    if (nextFile) onFileChange(nextFile);
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      disabled={disabled}
      className="hidden"
      onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
    />
  );

  if (variant === "compact") {
    if (compactChooseButton) {
      return (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {title}
            </span>
            {required ? (
              <span className="text-[11px] text-[var(--text-muted)]">Required</span>
            ) : null}
          </div>

          {input}

          <div
            className="relative mt-1 overflow-hidden bg-[var(--bg-tertiary)]"
            style={{ width: compactSize, height: compactSize }}
            onDrop={handleDrop}
            onDragOver={(event) => event.preventDefault()}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`${title} preview`}
                className="h-full w-full object-cover"
              />
            ) : null}

            {allowRemove && onRemove && previewUrl ? (
              <MediaImageRemoveButton
                disabled={disabled}
                onClick={onRemove}
                ariaLabel={`Remove ${title.toLowerCase()}`}
              />
            ) : null}
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="mt-1 h-9 rounded-[3px] border-[1.25px] border-[var(--border)] bg-[var(--bg-primary)] px-3 text-[11px] font-normal text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            style={{ width: compactSize }}
          >
            Choose image
          </button>

          {footer}
        </div>
      );
    }

    return (
      <div className="grid gap-2">
        {!titleBelowPreview && <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {title}
          </span>
          {required ? (
            <span className="text-[11px] text-[var(--text-muted)]">Required</span>
          ) : null}
        </div>}

        {input}

        {previewUrl ? (
          <div
            className="group relative mt-1 overflow-visible"
            style={{ width: compactSize, height: compactSize }}
          >
            {allowRemove && onRemove ? (
              <MediaImageRemoveButton
                disabled={disabled}
                onClick={onRemove}
                ariaLabel={`Remove ${title.toLowerCase()}`}
              />
            ) : null}

            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={(event) => event.preventDefault()}
              className="relative h-full w-full cursor-pointer overflow-hidden border border-[var(--border)] bg-[var(--bg-primary)] transition hover:border-[var(--border-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <img
                src={previewUrl}
                alt={`${title} preview`}
                className="h-full w-full object-cover"
              />
              <MediaImageChangeOverlay />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(event) => event.preventDefault()}
            className="filmwave-song-upload-drop"
            style={{ minHeight: compactSize }}
          >
            <BackendUploadIllustration />
            <span className="filmwave-song-upload-copy">{dropTitle}</span>
            <span className="filmwave-song-upload-copy">{dropDescription}</span>
          </button>
        )}

        {titleBelowPreview && (
          <span className={titleBelowPreviewClassName}>{title}</span>
        )}

        {footer}
      </div>
    );
  }

  return (
    <section className="filmwave-backend-section filmwave-song-form-card">
      <div className="filmwave-song-form-header">
        <h2 className="filmwave-backend-section-title">
          {title}
        </h2>
        {required ? (
          <span className="text-[11px] text-[var(--text-muted)]">Required</span>
        ) : null}
      </div>

      <div className="filmwave-song-form-body">
      {input}

      {previewUrl ? (
        <div className="filmwave-backend-artwork-preview">
          <div className="filmwave-backend-artwork-tile group">
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={(event) => event.preventDefault()}
              className="relative h-full w-full cursor-pointer overflow-hidden border-[1.25px] border-[var(--border)] bg-[var(--bg-secondary)] disabled:cursor-not-allowed disabled:opacity-60"
              aria-label={`Replace ${title.toLowerCase()}`}
            >
              <img
                src={previewUrl}
                alt={`${title} preview`}
                className="h-full w-full object-contain"
              />
              <MediaImageUploadOverlay />
            </button>
          </div>

          <div className="filmwave-backend-artwork-details">
            <div>
              <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                {file?.name || `Current ${title.toLowerCase()}`}
              </div>
              <div className="mt-[5px] text-[11px] leading-4 text-[var(--text-secondary)]">
                {help}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="filmwave-backend-button filmwave-backend-button-secondary"
              >
                Change image
              </button>
              {allowRemove && onRemove ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onRemove}
                  className="filmwave-backend-button filmwave-backend-button-secondary"
                >
                  Remove image
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={(event) => event.preventDefault()}
          className="filmwave-song-upload-drop"
        >
          <BackendUploadIllustration />
          <span className="filmwave-song-upload-copy">
            {dropTitle} or <span className="filmwave-song-upload-choose">Choose image</span>
          </span>
          <span className="filmwave-song-upload-copy">{dropDescription}</span>
        </button>
      )}

      {footer ? <div className="mt-4">{footer}</div> : null}
      </div>
    </section>
  );
}
