"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

import { parsePremiumPrice } from "@/lib/premiumPrice";
import ArtistSongLicenseSelector, {
  type ArtistSongLicenseType,
} from "@/components/artists/ArtistSongLicenseSelector";
import ArtistSongTagSections from "@/components/artists/ArtistSongTagSections";
import ArtistSongCreditsRightsSections, {
  type ArtistSongCredit as Credit,
  type ArtistSongRightsHolder as RightsHolder,
} from "@/components/artists/ArtistSongCreditsRightsSections";
import {
  BackendCheckbox,
  BackendInput,
  BackendSelect,
} from "@/components/backend/BackendControls";
import BackendSongFileUpload from "@/components/backend/BackendSongFileUpload";
import BackendSimilarSongs from "@/components/backend/BackendSimilarSongs";
import { saveSimilarSongReferences, type SimilarSongReference } from "@/lib/similarSongReferences";
import { SongFormSection } from "@/components/backend/SongFormSection";
import CheckMarkIcon from "@/components/icons/CheckMarkIcon";
import ChevronDownIcon from "@/components/icons/ChevronDownIcon";
import ChevronUpIcon from "@/components/icons/ChevronUpIcon";
import UploadIcon from "@/components/icons/UploadIcon";
import WarningIcon from "@/components/icons/WarningIcon";
import { analyzeArtistSongAudioFile } from "@/lib/artistSongAudioAnalysis";
import type { ArtistDashboardProfile } from "@/lib/artistDashboard";

type ArtistSongSummary = {
  id: string;
  title: string;
  status: string;
  duration: number;
  created_at: string;
  license_type?: ArtistSongLicenseType;
};

type ArtistSongsResponse = {
  song?: ArtistSongSummary;
  error?: string;
};

type ReleaseType = "single" | "ep" | "album";

type ArtistReleaseOption = {
  id: string;
  title: string;
  release_type: ReleaseType;
  cover_image_url: string | null;
  release_date: string | null;
  status: string;
  track_ids: string[];
};

type ArtistReleasesResponse = {
  releases?: ArtistReleaseOption[];
  release?: ArtistReleaseOption;
  error?: string;
};

type ArtistArtworkResponse = {
  song?: {
    id: string;
    cover_url: string | null;
  };
  release?: {
    id: string;
    cover_image_url: string | null;
  };
  error?: string;
};

type ArtistSongUploadFormProps = {
  artist: ArtistDashboardProfile;
  onClose: () => void;
  onUploaded: (song: ArtistSongSummary) => void;
};

const KEY_OPTIONS = [
  "Cmaj",
  "Cmin",
  "C#maj",
  "C#min",
  "Dbmaj",
  "Dbmin",
  "Dmaj",
  "Dmin",
  "D#maj",
  "D#min",
  "Ebmaj",
  "Ebmin",
  "Emaj",
  "Emin",
  "Fmaj",
  "Fmin",
  "F#maj",
  "F#min",
  "Gbmaj",
  "Gbmin",
  "Gmaj",
  "Gmin",
  "G#maj",
  "G#min",
  "Abmaj",
  "Abmin",
  "Amaj",
  "Amin",
  "A#maj",
  "A#min",
  "Bbmaj",
  "Bbmin",
  "Bmaj",
  "Bmin",
];

const RELEASE_TYPE_OPTIONS: { value: ReleaseType; label: string }[] = [
  { value: "single", label: "Single" },
  { value: "ep", label: "EP" },
  { value: "album", label: "Album" },
];

function titleFromFileName(fileName: string) {
  return fileName
    .replace(/\.[^/.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDuration(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "";
  const minutes = Math.floor(value / 60);
  const seconds = Math.round(value % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function normalizeYearInput(value: string) {
  return value.replace(/\D/g, "").slice(0, 4);
}

function releaseYearToDate(value: string) {
  if (!value) return null;
  if (!/^\d{4}$/.test(value)) return undefined;
  return `${value}-01-01`;
}

function SelectInput({
  value,
  onChange,
  children,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <BackendSelect
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      className={`filmwave-backend-select-end-control ${
        value ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
      }`}
    >
      {children}
    </BackendSelect>
  );
}

function NumericInput({
  value,
  onChange,
  placeholder,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const currentValue = Number(value || 0);

  return (
    <div className="relative">
      <BackendInput
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="filmwave-backend-input-end-control"
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 flex-col">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(String(Math.min(400, currentValue + 1)))}
          className="flex h-3.5 w-5 items-center justify-center text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Increase value"
        >
          <ChevronUpIcon />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(String(Math.max(1, currentValue - 1)))}
          className="-mt-0.5 flex h-3.5 w-5 items-center justify-center text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Decrease value"
        >
          <ChevronDownIcon />
        </button>
      </div>
    </div>
  );
}

function CheckboxInput({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled: boolean;
}) {
  return (
    <BackendCheckbox
      checked={checked}
      onChange={onChange}
      label={label}
      disabled={disabled}
      className="h-10 w-full self-end rounded-[var(--filmwave-backend-control-radius)] border-[1.25px] border-[var(--border)] bg-[var(--bg-primary)] px-3"
    />
  );
}

export default function ArtistSongUploadForm({
  artist,
  onClose,
  onUploaded,
}: ArtistSongUploadFormProps) {
  const canUpload =
    artist.status === "approved" && artist.permissions.includes("catalog:upload");
  const canEditMetadata = artist.permissions.includes("catalog:edit");
  const canEditRights = artist.permissions.includes("rights:edit");
  const canManageReleases =
    artist.status === "approved" && artist.permissions.includes("release:manage");

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [artworkPreviewUrl, setArtworkPreviewUrl] = useState<string | null>(null);
  const [stemFiles, setStemFiles] = useState<File[]>([]);
  const [waveformPeaks, setWaveformPeaks] = useState("");
  const [duration, setDuration] = useState(0);
  const [title, setTitle] = useState("");
  const [similarReferences, setSimilarReferences] = useState<SimilarSongReference[]>([]);
  const [bpm, setBpm] = useState("");
  const [songKey, setSongKey] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [instruments, setInstruments] = useState<string[]>([]);
  const [builds, setBuilds] = useState<string[]>([]);
  const [vocals, setVocals] = useState<string[]>([]);
  const [instrumental, setInstrumental] = useState(false);
  const [explicit, setExplicit] = useState(false);
  const [licenseType, setLicenseType] =
    useState<ArtistSongLicenseType>("standard");
  const [premiumPrice, setPremiumPrice] = useState("");
  const [credits, setCredits] = useState<Credit[]>([]);
  const [masterOwner, setMasterOwner] = useState("");
  const [publishingOwner, setPublishingOwner] = useState("");
  const [proAffiliation, setProAffiliation] = useState("");
  const [isrc, setIsrc] = useState("");
  const [iswc, setIswc] = useState("");
  const [copyrightYear, setCopyrightYear] = useState("");
  const [rightsNotes, setRightsNotes] = useState("");
  const [rightsHolders, setRightsHolders] = useState<RightsHolder[]>([]);
  const [releases, setReleases] = useState<ArtistReleaseOption[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(false);
  const [releaseLoadError, setReleaseLoadError] = useState("");
  const [selectedReleaseId, setSelectedReleaseId] = useState("");
  const [createReleaseOpen, setCreateReleaseOpen] = useState(false);
  const [createReleaseTitle, setCreateReleaseTitle] = useState("");
  const [createReleaseType, setCreateReleaseType] =
    useState<ReleaseType>("single");
  const [createReleaseDate, setCreateReleaseDate] = useState("");
  const [creatingRelease, setCreatingRelease] = useState(false);
  const [createReleaseError, setCreateReleaseError] = useState("");
  const [stage, setStage] = useState<"idle" | "analyzing" | "uploading" | "saving">(
    "idle",
  );
  const [saveStatus, setSaveStatus] = useState("");
  const [audioProgress, setAudioProgress] = useState(0);
  const [error, setError] = useState("");
  const [uploadComplete, setUploadComplete] = useState(false);

  const busy = stage !== "idle";
  const selectedRelease = useMemo(
    () => releases.find((release) => release.id === selectedReleaseId) ?? null,
    [releases, selectedReleaseId],
  );
  const releaseArtworkMode = createReleaseOpen || Boolean(selectedReleaseId);
  const releaseArtworkLocked = Boolean(selectedRelease?.cover_image_url);
  const displayedArtworkUrl = selectedRelease?.cover_image_url ?? artworkPreviewUrl;
  const artworkHelp = selectedRelease?.cover_image_url
    ? `This song will use ${selectedRelease.title} release artwork.`
    : releaseArtworkMode
      ? "This image will be used as the release artwork for this song."
      : undefined;

  useEffect(() => {
    if (!canManageReleases) return;

    let cancelled = false;
    setReleasesLoading(true);
    setReleaseLoadError("");

    void fetch(`/api/artists/${artist.id}/releases`, { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as ArtistReleasesResponse;
        if (!response.ok) {
          throw new Error(body.error || "Failed to load releases");
        }
        if (!cancelled) {
          setReleases(Array.isArray(body.releases) ? body.releases : []);
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setReleaseLoadError(
            loadError instanceof Error ? loadError.message : "Failed to load releases",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setReleasesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [artist.id, canManageReleases]);

  useEffect(() => {
    if (!artworkFile) {
      setArtworkPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(artworkFile);
    setArtworkPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [artworkFile]);

  const ownershipTotals = useMemo(() => {
    let master = 0;
    let publishing = 0;

    for (const holder of rightsHolders) {
      const percent = Number(holder.ownership_percent) || 0;
      if (holder.rights_type === "master" || holder.rights_type === "both") {
        master += percent;
      }
      if (holder.rights_type === "publishing" || holder.rights_type === "both") {
        publishing += percent;
      }
    }

    return {
      master: Math.round(master * 100) / 100,
      publishing: Math.round(publishing * 100) / 100,
    };
  }, [rightsHolders]);

  const rightsComplete =
    !canEditRights ||
    (rightsHolders.length > 0 &&
      Math.abs(ownershipTotals.master - 100) <= 0.01 &&
      Math.abs(ownershipTotals.publishing - 100) <= 0.01);

  const readiness = [
    { label: "Master audio", complete: Boolean(audioFile), required: true },
    { label: "Audio analysis", complete: Boolean(waveformPeaks && duration), required: true },
    { label: "Song title", complete: Boolean(title.trim()), required: true },
    { label: "BPM and key", complete: Boolean(bpm.trim() && songKey.trim()), required: false },
    { label: "Artwork", complete: Boolean(displayedArtworkUrl || artworkFile), required: Boolean(selectedReleaseId) },
    { label: "Release selection", complete: !createReleaseOpen, required: true },
    { label: "Music tags", complete: Boolean(genres.length && moods.length && instruments.length && builds.length && (instrumental || vocals.length)), required: false },
    { label: "Licensing", complete: licenseType !== "premium" || parsePremiumPrice(premiumPrice) !== null, required: true },
    { label: "Rights and ownership", complete: canEditRights && rightsComplete, required: canEditRights },
  ];
  const incompleteRequired = readiness.filter((item) => item.required && !item.complete);

  async function handleAudioFileChange(file: File | null) {
    setAudioFile(file);
    setWaveformPeaks("");
    setDuration(0);
    setBpm("");
    setSongKey("");
    setSaveStatus("");
    setError("");
    setUploadComplete(false);

    if (!file) return;

    if (!title.trim()) {
      setTitle(titleFromFileName(file.name));
    }

    try {
      setAudioProgress(0);
      setStage("analyzing");
      setSaveStatus("Generating waveform peaks and estimating BPM/key...");
      const analysis = await analyzeArtistSongAudioFile(file, artist.id, 1500, (percent) => setAudioProgress(percent * 0.3));
      setWaveformPeaks(analysis.peaksJson);
      setDuration(analysis.duration);

      if (analysis.bpm) {
        setBpm(String(analysis.bpm));
      }

      if (analysis.detectedKey && KEY_OPTIONS.includes(analysis.detectedKey)) {
        setSongKey(analysis.detectedKey);
      }

      setSaveStatus(
        `Generated ${analysis.peakCount.toLocaleString()} peaks${
          analysis.bpm ? ` and suggested ${analysis.bpm} BPM` : ""
        } — key ${analysis.detectedKey ?? "n/a"}, duration ${formatDuration(analysis.duration)}.`,
      );
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? `Failed to generate peaks/BPM/key: ${analysisError.message}`
          : "Failed to generate peaks/BPM/key.",
      );
    } finally {
      setStage("idle");
    }
  }

  function handleArtworkFileChange(file: File | null) {
    setArtworkFile(file);
    setError("");
    setSaveStatus("");
  }

  function handleStemFilesChange(files: File[]) {
    setStemFiles(files);
    setError("");
    setSaveStatus("");
    setUploadComplete(false);
  }

  function resetCreateReleaseForm() {
    setCreateReleaseTitle("");
    setCreateReleaseType("single");
    setCreateReleaseDate("");
    setCreateReleaseError("");
  }

  function closeCreateReleaseModal() {
    if (creatingRelease) return;
    setCreateReleaseOpen(false);
    resetCreateReleaseForm();
  }

  async function handleCreateRelease() {
    if (
      !canManageReleases ||
      creatingRelease ||
      !createReleaseTitle.trim() ||
      !artworkFile
    ) {
      return;
    }

    const releaseDate = releaseYearToDate(createReleaseDate);
    if (releaseDate === undefined) {
      setCreateReleaseError("Enter a valid four-digit release year.");
      return;
    }

    try {
      setCreatingRelease(true);
      setCreateReleaseError("");

      const response = await fetch(`/api/artists/${artist.id}/releases`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: createReleaseTitle.trim(),
          release_type: createReleaseType,
          release_date: releaseDate,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as ArtistReleasesResponse;

      if (!response.ok || !body.release) {
        throw new Error(body.error || "Failed to create release");
      }

      let release = body.release;

      try {
        const artworkFormData = new FormData();
        artworkFormData.append("file", artworkFile);

        const artworkResponse = await fetch(
          `/api/artists/${artist.id}/releases/${release.id}/artwork`,
          { method: "POST", body: artworkFormData },
        );
        const artworkBody = (await artworkResponse.json().catch(() => ({}))) as ArtistArtworkResponse;

        if (!artworkResponse.ok || !artworkBody.release?.cover_image_url) {
          throw new Error(artworkBody.error || "Failed to upload release artwork");
        }

        release = {
          ...release,
          cover_image_url: artworkBody.release.cover_image_url,
        };
      } catch (artworkError) {
        await fetch(`/api/artists/${artist.id}/releases/${release.id}`, {
          method: "DELETE",
        }).catch(() => undefined);
        throw artworkError;
      }

      setReleases((current) => [
        release,
        ...current.filter((item) => item.id !== release.id),
      ]);
      setSelectedReleaseId(release.id);
      setArtworkFile(null);
      setCreateReleaseOpen(false);
      resetCreateReleaseForm();
    } catch (createError) {
      setCreateReleaseError(
        createError instanceof Error
          ? createError.message
          : "Failed to create release",
      );
    } finally {
      setCreatingRelease(false);
    }
  }

  function resetPage() {
    setAudioFile(null);
    setArtworkFile(null);
    setStemFiles([]);
    setWaveformPeaks("");
    setDuration(0);
    setTitle("");
    setBpm("");
    setSongKey("");
    setGenres([]);
    setMoods([]);
    setRegions([]);
    setInstruments([]);
    setBuilds([]);
    setVocals([]);
    setInstrumental(false);
    setExplicit(false);
    setLicenseType("standard");
    setPremiumPrice("");
    setCredits([]);
    setMasterOwner("");
    setPublishingOwner("");
    setProAffiliation("");
    setIsrc("");
    setIswc("");
    setCopyrightYear("");
    setRightsNotes("");
    setRightsHolders([]);
    setSelectedReleaseId("");
    setCreateReleaseOpen(false);
    resetCreateReleaseForm();
    setSaveStatus("");
    setError("");
    setUploadComplete(false);
    setSimilarReferences([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (uploadComplete) {
      resetPage();
      return;
    }

    if (!canUpload || !canEditMetadata || busy || creatingRelease) return;

    if (licenseType === "premium" && parsePremiumPrice(premiumPrice) === null) {
      setError("Enter a valid positive USD license price (up to two decimal places).");
      return;
    }
    if (createReleaseOpen) {
      setError("Create the release before uploading the song.");
      return;
    }
    if (!audioFile) {
      setError("Choose an audio file before uploading.");
      return;
    }
    if (!title.trim()) {
      setError("Add a song title before uploading.");
      return;
    }
    if (!waveformPeaks || !duration) {
      setError("Wait for the audio analysis to finish before uploading.");
      return;
    }
    if (!rightsComplete) {
      setError("Master and publishing ownership splits must each total 100% before uploading.");
      return;
    }
    if (selectedReleaseId && !selectedRelease?.cover_image_url && !artworkFile) {
      setError("Add release artwork before uploading the song.");
      return;
    }

    try {
      setError("");
      setAudioProgress(30);
      setStage("uploading");

      if (selectedReleaseId && !selectedRelease?.cover_image_url && artworkFile) {
        setSaveStatus("Uploading release artwork...");
        const releaseArtworkFormData = new FormData();
        releaseArtworkFormData.append("file", artworkFile);

        const releaseArtworkResponse = await fetch(
          `/api/artists/${artist.id}/releases/${selectedReleaseId}/artwork`,
          { method: "POST", body: releaseArtworkFormData },
        );
        const releaseArtworkBody = (await releaseArtworkResponse
          .json()
          .catch(() => ({}))) as ArtistArtworkResponse;

        if (!releaseArtworkResponse.ok || !releaseArtworkBody.release?.cover_image_url) {
          throw new Error(
            releaseArtworkBody.error || "Failed to upload release artwork",
          );
        }

        setReleases((current) =>
          current.map((release) =>
            release.id === selectedReleaseId
              ? {
                  ...release,
                  cover_image_url: releaseArtworkBody.release?.cover_image_url ?? null,
                }
              : release,
          ),
        );
        setArtworkFile(null);
      }

      setSaveStatus("Uploading and processing audio...");

      const formData = new FormData();
      formData.append("file", audioFile);
      stemFiles.forEach((stemFile) => formData.append("stems", stemFile));
      formData.append("title", title.trim());
      formData.append("waveformPeaks", waveformPeaks);
      formData.append("duration", String(duration));
      formData.append("licenseType", licenseType);
      if (licenseType === "premium") formData.append("premiumPriceCents", String(parsePremiumPrice(premiumPrice)));
      if (selectedReleaseId) {
        formData.append("releaseId", selectedReleaseId);
        formData.append("useReleaseArtwork", "true");
      }

      const uploadResponse = await fetch(`/api/artists/${artist.id}/songs`, {
        method: "POST",
        body: formData,
      });
      const uploadBody = (await uploadResponse.json().catch(() => ({}))) as ArtistSongsResponse;

      if (!uploadResponse.ok || !uploadBody.song) {
        throw new Error(uploadBody.error || "Failed to upload song");
      }

      const uploadedSong = uploadBody.song;
      setAudioProgress(80);
      onUploaded(uploadedSong);

      setStage("saving");
      setSaveStatus("Saving metadata, credits, and rights...");

      const detailBody: Record<string, unknown> = {
        metadata: {
          title: title.trim(),
          bpm,
          key: songKey,
          genres,
          moods,
          regions,
          instruments,
          builds,
          vocals,
          instrumental,
          explicit,
        },
        credits,
      };

      if (canEditRights) {
        detailBody.rights = {
          master_owner: masterOwner,
          publishing_owner: publishingOwner,
          pro_affiliation: proAffiliation,
          isrc,
          iswc,
          copyright_year: copyrightYear,
          notes: rightsNotes,
        };
        detailBody.rights_holders = rightsHolders;
      }

      const detailsResponse = await fetch(
        `/api/artists/${artist.id}/songs/${uploadedSong.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(detailBody),
        },
      );
      const detailsBody = (await detailsResponse.json().catch(() => ({}))) as ArtistSongsResponse;

      if (!detailsResponse.ok || !detailsBody.song) {
        throw new Error(
          detailsBody.error ||
            "Audio uploaded, but the track details could not be saved. Return to Music to finish the draft.",
        );
      }

      setAudioProgress(90);
      if (artworkFile && !selectedReleaseId) {
        setSaveStatus("Uploading song artwork...");
        const artworkFormData = new FormData();
        artworkFormData.append("file", artworkFile);

        const artworkResponse = await fetch(
          `/api/artists/${artist.id}/songs/${uploadedSong.id}/artwork`,
          { method: "POST", body: artworkFormData },
        );
        const artworkBody = (await artworkResponse.json().catch(() => ({}))) as ArtistArtworkResponse;

        if (!artworkResponse.ok || !artworkBody.song?.cover_url) {
          throw new Error(
            artworkBody.error ||
              "Song saved, but its artwork could not be uploaded. Return to Music to finish the draft.",
          );
        }
      }

      setAudioProgress(95);
      setUploadComplete(true);
      if (similarReferences.length) {
        setSaveStatus("Saving similar-song references...");
        try {
          await saveSimilarSongReferences(uploadedSong.id, similarReferences, artist.id);
        } catch {
          setSaveStatus("Song saved as a draft, but similar-song references could not be saved. You can add them when editing the song.");
          return;
        }
      }
      setAudioProgress(100);
      setSaveStatus("Song uploaded and saved as a draft.");
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "Failed to upload song",
      );
      setSaveStatus("");
    } finally {
      setStage("idle");
    }
  }

  return (
    <div>
      <form
        className="filmwave-song-form grid w-full gap-4 xl:grid-cols-[minmax(0,1fr)_340px]"
        onSubmit={handleSubmit}
      >
        <div className="filmwave-song-form-main grid min-w-0 gap-4">
          <BackendSongFileUpload
            audioFile={audioFile}
            onAudioFileChange={(file) => void handleAudioFileChange(file)}
            audioStatus={
              stage === "analyzing"
                ? "Generating waveform peaks and estimating BPM/key..."
                : ""
            }
            audioStatusBusy={stage === "analyzing"}
            audioProgress={audioProgress}
            audioWorkStatus={stage === "uploading" || stage === "saving" ? saveStatus || "Preparing upload..." : undefined}
            stemFiles={stemFiles}
            onStemFilesChange={handleStemFilesChange}
            artworkFile={artworkFile}
            artworkPreviewUrl={displayedArtworkUrl}
            onArtworkFileChange={handleArtworkFileChange}
            onRemoveArtwork={() => setArtworkFile(null)}
            artworkTitle={releaseArtworkMode ? "Release image" : "Cover image"}
            artworkActionLabel={
              releaseArtworkMode ? "Choose Release Image" : "Choose Cover Art"
            }
            artworkDisabled={releaseArtworkLocked}
            artworkHelp={artworkHelp}
            disabled={
              !canUpload ||
              !canEditMetadata ||
              busy ||
              creatingRelease ||
              uploadComplete
            }
          />

          <SongFormSection
            title="Song Info"
            bodyClassName="grid gap-3 px-5 pb-5 md:grid-cols-2 xl:grid-cols-4"
          >
              <div>
                <BackendInput
                  aria-label="Song Title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Song Title"
                  disabled={!canEditMetadata || busy || uploadComplete}
                />
              </div>
              <div>
                <BackendInput
                  aria-label="Artist"
                  value={artist.name}
                  placeholder="Artist"
                  readOnly
                />
              </div>
              {canManageReleases ? (
                <div>
                  <SelectInput
                    value={createReleaseOpen ? "__create__" : selectedReleaseId}
                    onChange={(value) => {
                      if (value === "__create__") {
                        resetCreateReleaseForm();
                        setSelectedReleaseId("");
                        setCreateReleaseOpen(true);
                        return;
                      }
                      setCreateReleaseOpen(false);
                      resetCreateReleaseForm();
                      setSelectedReleaseId(value);
                    }}
                    disabled={
                      busy || uploadComplete || releasesLoading || creatingRelease
                    }
                  >
                    <option value="">
                      {releasesLoading ? "Loading releases..." : "Not part of a release"}
                    </option>
                    {releases.map((release) => (
                      <option key={release.id} value={release.id}>
                        {release.title}
                      </option>
                    ))}
                    <option value="__create__">+ Create new release</option>
                  </SelectInput>
                  {releaseLoadError ? (
                    <div className="mt-1 text-[10px] leading-4 text-[var(--danger)]">
                      {releaseLoadError}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div>
                <NumericInput
                  value={bpm}
                  onChange={setBpm}
                  placeholder="BPM"
                  disabled={!canEditMetadata || busy || uploadComplete}
                />
              </div>
              <div>
                <SelectInput
                  value={songKey}
                  onChange={setSongKey}
                  disabled={!canEditMetadata || busy || uploadComplete}
                >
                  <option value="">Key</option>
                  {KEY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <BackendInput
                  aria-label="Duration"
                  value={formatDuration(duration)}
                  readOnly
                  placeholder="Duration"
                />
              </div>
              <div>
                <CheckboxInput
                  checked={instrumental}
                  onChange={setInstrumental}
                  label="Instrumental"
                  disabled={!canEditMetadata || busy || uploadComplete}
                />
              </div>
              <div>
                <CheckboxInput
                  checked={explicit}
                  onChange={setExplicit}
                  label="Explicit"
                  disabled={!canEditMetadata || busy || uploadComplete}
                />
              </div>
          </SongFormSection>

          <BackendSimilarSongs value={similarReferences} onChange={setSimilarReferences} disabled={!canEditMetadata || busy || uploadComplete} />

          <ArtistSongLicenseSelector
            value={licenseType}
            onChange={setLicenseType}
            price={premiumPrice}
            onPriceChange={setPremiumPrice}
            disabled={!canEditMetadata || busy || uploadComplete}
          />

          {createReleaseOpen ? (
            <SongFormSection
              title="New Release"
              bodyClassName="grid gap-4 px-5 pb-5"
            >
                <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      Release title
                    </span>
                    <BackendInput
                      type="text"
                      value={createReleaseTitle}
                      onChange={(event) => setCreateReleaseTitle(event.target.value)}
                      maxLength={180}
                      disabled={creatingRelease || busy || uploadComplete}
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      Type
                    </span>
                    <SelectInput
                      value={createReleaseType}
                      onChange={(value) => setCreateReleaseType(value as ReleaseType)}
                      disabled={creatingRelease || busy || uploadComplete}
                    >
                      {RELEASE_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </SelectInput>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      Year
                    </span>
                    <BackendInput
                      type="text"
                      inputMode="numeric"
                      value={createReleaseDate}
                      onChange={(event) =>
                        setCreateReleaseDate(normalizeYearInput(event.target.value))
                      }
                      maxLength={4}
                      placeholder="Year"
                      disabled={creatingRelease || busy || uploadComplete}
                    />
                  </label>
                </div>

                {createReleaseError ? (
                  <div className="text-xs leading-5 text-[var(--danger)]">
                    {createReleaseError}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeCreateReleaseModal}
                    disabled={creatingRelease}
                    className="filmwave-backend-button filmwave-backend-button-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateRelease()}
                    disabled={
                      creatingRelease ||
                      busy ||
                      uploadComplete ||
                      !createReleaseTitle.trim() ||
                      !artworkFile ||
                      Boolean(createReleaseDate && !/^\d{4}$/.test(createReleaseDate))
                    }
                    className="filmwave-backend-button filmwave-backend-button-primary"
                  >
                    {creatingRelease ? "Creating..." : "Create Release"}
                  </button>
                </div>
            </SongFormSection>
          ) : null}

          <ArtistSongTagSections
            genres={genres}
            onGenresChange={setGenres}
            moods={moods}
            onMoodsChange={setMoods}
            regions={regions}
            onRegionsChange={setRegions}
            instruments={instruments}
            onInstrumentsChange={setInstruments}
            builds={builds}
            onBuildsChange={setBuilds}
            vocals={vocals}
            onVocalsChange={setVocals}
            disabled={!canEditMetadata || busy || uploadComplete}
          />

          <ArtistSongCreditsRightsSections
            credits={credits}
            onCreditsChange={setCredits}
            creditsDisabled={!canEditMetadata || busy || uploadComplete}
            canAddCredit={canEditMetadata && !uploadComplete}
            rightsHolders={rightsHolders}
            onRightsHoldersChange={setRightsHolders}
            masterOwner={masterOwner}
            onMasterOwnerChange={setMasterOwner}
            publishingOwner={publishingOwner}
            onPublishingOwnerChange={setPublishingOwner}
            proAffiliation={proAffiliation}
            onProAffiliationChange={setProAffiliation}
            copyrightYear={copyrightYear}
            onCopyrightYearChange={setCopyrightYear}
            isrc={isrc}
            onIsrcChange={setIsrc}
            iswc={iswc}
            onIswcChange={setIswc}
            rightsNotes={rightsNotes}
            onRightsNotesChange={setRightsNotes}
            ownershipTotals={ownershipTotals}
            canEditRights={canEditRights}
            rightsDisabled={!canEditRights || busy || uploadComplete}
            canAddRightsHolder={canEditRights && !uploadComplete}
            rightsReadOnlyMessage="Your role cannot edit ownership. You can upload the draft, and a manager or owner can complete rights before submission."
            rightsReadOnlyClassName="border-[1.25px] border-[var(--border)] bg-[var(--bg-primary)] p-3 text-xs leading-5 text-[var(--text-muted)]"
          />
        </div>

        <aside className="filmwave-song-form-sidebar grid h-fit gap-4 xl:sticky xl:top-[88px] xl:mt-14">
          <SongFormSection title="Upload readiness" bodyClassName="grid gap-3">
            {uploadComplete ? (
              <p className="text-xs text-[var(--text-secondary)]">Saved as a draft. Finish preparing your track in Music before submitting for review.</p>
            ) : (
              <>
                <p className="text-xs leading-5 text-[var(--text-secondary)]">
                  {incompleteRequired.length ? `${incompleteRequired.length} required item${incompleteRequired.length === 1 ? "" : "s"} remaining` : "Ready to save as a draft"}
                </p>
                <ul className="grid gap-3">
                  {readiness.map((item) => (
                    <li key={item.label} className="flex items-center gap-2.5 text-xs">
                      <span aria-hidden="true" className={`filmwave-backend-checkbox-box flex h-4 w-4 shrink-0 items-center justify-center border-[1.25px] ${item.complete ? "border-[var(--text-primary)] bg-[var(--text-primary)]" : "border-[var(--border)] bg-[var(--bg-secondary)]"}`}>
                        {item.complete ? <CheckMarkIcon size={10} strokeWidth={3} className="text-[var(--bg-primary)]" /> : null}
                      </span>
                      <span className="flex-1 text-[var(--text-primary)]">{item.label}</span>
                      <span className="sr-only">{item.complete ? "Complete" : item.label === "Rights and ownership" && !canEditRights ? "Manager required" : item.required ? "Required" : "Recommended"}</span>
                    </li>
                  ))}
                </ul>
                {!canEditRights ? <p className="text-[11px] leading-4 text-[var(--text-muted)]">A manager or owner must confirm rights before submission.</p> : null}
              </>
            )}
          </SongFormSection>

          {(saveStatus || error) ? (
            <SongFormSection
              title="Upload Status"
              divided
              bodyClassName="grid gap-3 px-5 pb-5"
            >
                {error ? (
                  <div className="rounded-[3px] bg-[rgba(220,88,79,0.08)] p-3 text-xs leading-5 text-[#dc584f]">
                    {error}
                  </div>
                ) : null}
                {saveStatus ? (
                  <div className="bg-[var(--bg-tertiary)] p-3 text-xs leading-5 text-[var(--text-secondary)]">
                    {saveStatus}
                  </div>
                ) : null}
            </SongFormSection>
          ) : null}

          <div className="grid gap-2">
              <button
                type="submit"
                disabled={
                  !canUpload ||
                  !canEditMetadata ||
                  busy ||
                  creatingRelease ||
                  createReleaseOpen
                }
                className="filmwave-backend-button filmwave-backend-button-primary w-full"
              >
                {!busy ? <UploadIcon size={15} /> : null}
                <span>
                  {uploadComplete
                    ? "Upload Another Song"
                    : stage === "analyzing"
                      ? "Analyzing..."
                      : stage === "uploading"
                        ? "Uploading..."
                        : stage === "saving"
                          ? "Saving..."
                          : "Upload Song"}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                disabled={busy || creatingRelease}
                className="filmwave-backend-button filmwave-backend-button-secondary w-full"
              >
                Back to Music
              </button>
          </div>
        </aside>
      </form>
    </div>
  );
}