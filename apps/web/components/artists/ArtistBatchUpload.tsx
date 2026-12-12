"use client";

import { useEffect, useRef, useState } from "react";
import { SongUploadDropzone, SongUploadFileRow, songUploadFileSize } from "@/components/backend/SongUploadPanel";
import { analyzeArtistSongAudioFile } from "@/lib/artistSongAudioAnalysis";
import type { Song } from "@/lib/types";

type DraftSong = {
  id: string;
  title: string;
  status: string;
  duration: number;
  created_at: string;
  bpm?: number | null;
  key?: string | null;
  player_song?: Song;
};

type QueueEntry = {
  id: string;
  file: File;
  stage: "queued" | "analyzing" | "uploading" | "processing" | "saving" | "ready" | "analysis-error" | "upload-error" | "details-error";
  progress: number | null;
  message?: string;
  song?: DraftSong;
};

type Props = {
  artistId: string;
  onUploaded: (song: DraftSong) => void;
  onEdit: (songId: string) => void;
};

function fileId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function titleFromFile(file: File) {
  return (file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() || "Untitled").slice(0, 160);
}

function uploadMaster(
  url: string,
  body: FormData,
  onProgress: (percent: number) => void,
  onProcessing: () => void,
): Promise<DraftSong> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
      }
    };
    request.upload.onload = onProcessing;
    request.onload = () => {
      let result: { song?: DraftSong; error?: string } = {};
      try { result = JSON.parse(request.responseText); } catch { /* response may not be JSON */ }
      if (request.status >= 200 && request.status < 300 && result.song?.id) {
        resolve(result.song);
      } else {
        reject(new Error(result.error || `Upload did not complete (HTTP ${request.status}).`));
      }
    };
    request.onerror = () => reject(new Error("Connection interrupted during upload."));
    request.onabort = () => reject(new Error("Upload interrupted."));
    request.send(body);
  });
}

const statusLabels: Record<QueueEntry["stage"], string> = {
  queued: "Queued",
  analyzing: "Analyzing",
  uploading: "Uploading",
  processing: "Processing",
  saving: "Saving details",
  ready: "Draft ready",
  "analysis-error": "Analysis failed",
  "upload-error": "Check upload",
  "details-error": "Draft saved",
};

export default function ArtistBatchUpload({ artistId, onUploaded, onEdit }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const running = useRef(false);
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [selectionError, setSelectionError] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function update(id: string, patch: Partial<QueueEntry>) {
    if (mounted.current) setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...patch } : entry));
  }

  function addFiles(files: File[]) {
    if (running.current) return;
    const accepted = files.filter((file) => file.size > 0 && file.type.startsWith("audio/"));
    setSelectionError(accepted.length !== files.length ? "Only non-empty audio files can be added." : "");
    setEntries((current) => {
      const seen = new Set(current.map((entry) => entry.id));
      const next = [...current];
      for (const file of accepted) {
        const id = fileId(file);
        if (seen.has(id)) continue;
        seen.add(id);
        next.push({ id, file, stage: "queued", progress: 0 });
      }
      return next;
    });
  }

  async function processQueue() {
    if (running.current) return;
    const pending = entries.filter((entry) => entry.stage === "queued" || entry.stage === "analysis-error");
    if (!pending.length) return;
    running.current = true;
    setBusy(true);
    try {
      // Sequential processing avoids competing analysis jobs and server transcodes.
      for (const entry of pending) {
        if (!mounted.current) break;
        update(entry.id, { stage: "analyzing", progress: 0, message: undefined });
        let analysis: Awaited<ReturnType<typeof analyzeArtistSongAudioFile>>;
        try {
          analysis = await analyzeArtistSongAudioFile(entry.file, artistId, 1500);
          if (!analysis.peaksJson || !Number.isFinite(analysis.duration) || analysis.duration <= 0) throw new Error("Audio analysis did not return valid waveform data.");
        } catch (error) {
          update(entry.id, { stage: "analysis-error", message: error instanceof Error ? error.message : "Audio analysis failed." });
          continue;
        }
        if (!mounted.current) break;
        const title = titleFromFile(entry.file);
        const body = new FormData();
        body.append("file", entry.file);
        body.append("title", title);
        body.append("waveformPeaks", analysis.peaksJson);
        body.append("duration", String(analysis.duration));
        body.append("licenseType", "standard");
        update(entry.id, { stage: "uploading", progress: null });
        let song: DraftSong;
        try {
          song = await uploadMaster(
            `/api/artists/${artistId}/songs`,
            body,
            (progress) => update(entry.id, { progress }),
            () => update(entry.id, { stage: "processing", progress: 100 }),
          );
        } catch (error) {
          // A lost response may still mean a draft was created. Never automatically repeat a POST.
          update(entry.id, { stage: "upload-error", message: (error instanceof Error ? error.message : "Upload failed.") + " Check Music before uploading this file again." });
          continue;
        }
        if (!mounted.current) break;
        update(entry.id, { stage: "saving", song });
        try {
          const response = await fetch(`/api/artists/${artistId}/songs/${song.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              metadata: {
                title,
                bpm: analysis.bpm && analysis.bpm >= 1 && analysis.bpm <= 400 ? analysis.bpm : null,
                key: analysis.detectedKey ?? null,
              },
            }),
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || !result.song) throw new Error(result.error || "Detected metadata could not be saved.");
          song = { ...song, ...result.song, player_song: song.player_song };
          update(entry.id, { stage: "ready", song, progress: 100 });
        } catch (error) {
          update(entry.id, { stage: "details-error", song, message: (error instanceof Error ? error.message : "Could not save analysis details.") + " Open the existing draft to finish its details." });
        }
        if (mounted.current) onUploaded(song);
      }
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const pendingCount = entries.filter((entry) => entry.stage === "queued" || entry.stage === "analysis-error").length;

  return (
    <section className="filmwave-backend-section filmwave-song-form-card filmwave-song-upload-panel">
      <input
        ref={input}
        type="file"
        accept="audio/*"
        multiple
        disabled={busy}
        className="hidden"
        onChange={(event) => { addFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }}
      />
      <SongUploadDropzone
        disabled={busy}
        onBrowse={() => input.current?.click()}
        onFiles={addFiles}
        help="Upload individual tracks or an entire release"
      />

      {selectionError ? <p role="alert" className="mt-3 text-xs text-[var(--status-error,#dc584f)]">{selectionError}</p> : null}
      {entries.length ? (
        <div className="filmwave-song-upload-list">
          <div className="flex items-center justify-between gap-3">
            <h3 className="filmwave-song-upload-list-title">Upload queue</h3>
            <span className="text-xs text-[var(--text-secondary)]">{entries.filter((entry) => entry.song).length} of {entries.length} drafts saved</span>
          </div>
          <div aria-live="polite" className="grid gap-3">
            {entries.map((entry) => (
              <SongUploadFileRow
                key={entry.id}
                name={entry.file.name}
                detail={entry.message || (entry.stage === "analyzing" ? "Detecting BPM and key" : entry.stage === "uploading" ? "Uploading audio" : entry.stage === "processing" ? "Preparing streaming audio" : entry.stage === "queued" ? "Waiting to upload" : songUploadFileSize(entry.file))}
                status={entry.stage === "uploading" && entry.progress !== null ? `${entry.progress}%` : statusLabels[entry.stage]}
                progress={
                  entry.stage === "uploading"
                    ? entry.progress
                    : entry.stage === "analyzing" || entry.stage === "processing" || entry.stage === "saving"
                      ? null
                      : entry.stage === "queued" ? 0 : undefined
                }
                action={entry.song && (entry.stage === "ready" || entry.stage === "details-error") ? (
                  <button type="button" onClick={() => onEdit(entry.song!.id)} className="filmwave-backend-button filmwave-backend-button-compact filmwave-backend-button-secondary">Edit draft</button>
                ) : !busy && (entry.stage === "queued" || entry.stage === "analysis-error" || entry.stage === "upload-error") ? (
                  <button type="button" onClick={() => setEntries((current) => current.filter((item) => item.id !== entry.id))} className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Remove</button>
                ) : null}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)]">{busy ? "Keep this Music workspace open until processing finishes. You can edit completed drafts." : "Drafts are not submitted for review automatically."}</p>
            <div className="flex gap-2">
              {!busy && entries.some((entry) => entry.song) ? <button type="button" className="filmwave-backend-button filmwave-backend-button-secondary" onClick={() => setEntries((current) => current.filter((entry) => !entry.song))}>Clear completed</button> : null}
              <button type="button" disabled={busy || !pendingCount} onClick={() => void processQueue()} className="filmwave-backend-button filmwave-backend-button-primary">{busy ? "Processing music…" : `Upload ${pendingCount} draft${pendingCount === 1 ? "" : "s"}`}</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
