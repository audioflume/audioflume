"use client";

import PageLoading from "@/components/PageLoading";
import LoadingSpinner from "@/components/LoadingSpinner";

import { PremiumLabel } from "@filmwave/shared";
import { useEffect, useMemo, useState } from "react";
import type { Song } from "@/lib/types";
import { usePlayer } from "@/context/PlayerContext";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import PauseIcon from "@/components/icons/PauseIcon";

import AdminContentPage from "@/components/admin/AdminContentPage";
import BackendSearchBar from "@/components/backend/BackendSearchBar";
import { BackendCheckbox } from "@/components/backend/BackendControls";
import ApprovedSongPublishButton from "@/components/admin/ApprovedSongPublishButton";
import Toast from "@/components/Toast";

type ReviewStatus =
  | "submitted"
  | "changes_requested"
  | "rejected"
  | "approved"
  | "published";

type ReviewFilter = "all" | ReviewStatus;
type ReviewAction = "request_changes" | "reject" | "approve" | "publish";

type ArtistProfileSummary = {
  id: string;
  name: string;
  slug: string;
  status: string;
  profile_image_url?: string | null;
};

type SubmissionSummary = {
  id: string;
  title: string;
  artist: string;
  status: ReviewStatus;
  duration: number;
  key: string | null;
  bpm: number | null;
  cover_url: string | null;
  audio_url: string | null;
  playback_url: string | null;
  hls_url: string | null;
  waveform_peaks: string | null;
  license_type?: "standard" | "premium" | null;
  premium_price_cents?: number | null;
  created_at: string;
  artist_profile: ArtistProfileSummary | null;
  revision_pending?: boolean;
  live_status?: ReviewStatus;
};

type SubmissionSong = SubmissionSummary & {
  genres: string[];
  moods: string[];
  regions: string[];
  instruments: string[];
  builds: string[];
  vocals: string[];
  instrumental: boolean;
  explicit: boolean;
  audio_url: string | null;
  playback_url: string | null;
  hls_url: string | null;
};

type Credit = {
  id: string;
  credit_name: string;
  credit_role: string;
  position: number;
};

type Rights = {
  master_owner: string | null;
  publishing_owner: string | null;
  pro_affiliation: string | null;
  isrc: string | null;
  iswc: string | null;
  copyright_year: number | null;
  rights_confirmed: boolean;
  notes: string | null;
};

type RightsHolder = {
  id: string;
  holder_name: string;
  rights_type: "master" | "publishing" | "both";
  ownership_percent: number | string | null;
  pro_affiliation: string | null;
  ipi_cae_number: string | null;
};

type ReviewEvent = {
  id: string;
  action: "changes_requested" | "rejected" | "approved" | "published";
  notes: string | null;
  reviewed_by_clerk_user_id: string | null;
  created_at: string;
};

type QueueResponse = {
  songs?: SubmissionSummary[];
  error?: string;
};

type DetailsResponse = {
  song?: SubmissionSong;
  artist?: ArtistProfileSummary;
  credits?: Credit[];
  rights?: Rights | null;
  rights_holders?: RightsHolder[];
  reviews?: ReviewEvent[];
  revision_pending?: boolean;
  live_status?: ReviewStatus;
  error?: string;
};

const FILTERS: { value: ReviewFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "submitted", label: "Submitted" },
  { value: "changes_requested", label: "Changes" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "published", label: "Published" },
];

function formatStatus(status: ReviewStatus | ReviewEvent["action"]) {
  if (status === "changes_requested") return "Changes requested";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusStyle(status: ReviewStatus) {
  if (status === "published" || status === "approved") {
    return {
      color: "var(--status-success, #48b571)",
      background: "var(--status-success-soft, rgba(72, 181, 113, 0.12))",
    };
  }

  if (status === "submitted" || status === "changes_requested") {
    return {
      color: "var(--text-secondary)",
      background: "var(--bg-tertiary)",
    };
  }

  return {
    color: "var(--status-error, #dc584f)",
    background: "var(--status-error-soft, rgba(220, 88, 79, 0.12))",
  };
}

function StatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span
      className="filmwave-backend-status-badge"
      style={statusStyle(status)}
    >
      {formatStatus(status)}
    </span>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatDuration(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "—";
  const minutes = Math.floor(value / 60);
  const seconds = Math.round(value % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function TagGroup({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null;

  return (
    <div>
      <div className="mb-2 text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex h-7 items-center rounded-full bg-[var(--bg-tertiary)] px-2.5 text-[11px] text-[var(--text-secondary)]"
          >
            {value}
          </span>
        ))}
      </div>
    </div>
  );
}

function DetailValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
        {label}
      </div>
      <div className="mt-1.5 text-xs text-[var(--text-primary)]">{value || "—"}</div>
    </div>
  );
}

function ReviewCover({
  coverUrl,
  title,
  onPlay,
  playing,
  playable,
}: {
  coverUrl: string | null;
  title: string;
  onPlay: () => void;
  playing: boolean;
  playable: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={!playable}
      aria-label={playing ? "Pause song" : "Play song"}
      title={playing ? `Pause ${title}` : `Play ${title}`}
      className="group/review-cover relative h-[52px] w-[52px] cursor-pointer overflow-hidden rounded-none bg-[var(--bg-tertiary)] disabled:cursor-default"
    >
      {coverUrl ? (
        <img src={coverUrl} alt={title} className="h-full w-full object-cover" />
      ) : null}
      {playable ? (
        <span
          className={`absolute inset-0 flex items-center justify-center bg-[var(--media-overlay-strong)] text-[var(--media-overlay-contrast)] transition ${playing ? "opacity-100" : "opacity-0 group-hover/admin-song-row:opacity-100 group-focus-visible/review-cover:opacity-100"}`}
        >
          {playing ? <PauseIcon /> : <PlayIconSmall />}
        </span>
      ) : null}
    </button>
  );
}

export default function AdminMusicReviewPage() {
  const [songs, setSongs] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReviewFilter>("all");
  const [selectedSongId, setSelectedSongId] = useState("");
  const [details, setDetails] = useState<DetailsResponse | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [actionLoading, setActionLoading] = useState<ReviewAction | null>(null);
  const [toastMessage, setToastMessage] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const { currentSong, isPlaying, togglePlayPause, setQueue, closePlayer } = usePlayer();
  const playingId = isPlaying ? currentSong?.id : null;
  const previewSongs = useMemo<Song[]>(() => songs.filter((song) => Boolean(song.audio_url)).map((song) => ({
    id: song.id,
    title: song.title,
    artist: song.artist,
    audioUrl: song.audio_url!,
    playbackUrl: song.playback_url || song.audio_url!,
    hlsUrl: song.hls_url || "",
    stems: [],
    coverArt: song.cover_url,
    waveformPeaks: song.waveform_peaks || "[]",
    duration: Number(song.duration) || 0,
    key: song.key ?? "",
    bpm: song.bpm ?? 0,
    genres: [], moods: [], regions: [], instruments: [], builds: [], vocals: [],
    instrumental: false,
    editPoints: "",
    downloadCount: 0,
  })), [songs]);

  useEffect(() => {
    setQueue(previewSongs);
  }, [previewSongs, setQueue]);

  async function loadQueue() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/admin/song-reviews", { cache: "no-store" });
      const body = (await response.json().catch(() => ({}))) as QueueResponse;

      if (!response.ok) {
        throw new Error(body.error || "Failed to load music review queue");
      }

      setSongs(Array.isArray(body.songs) ? body.songs : []);
      setSelectedIds([]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Failed to load music review queue",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue();

  }, []);

  const counts = useMemo(() => {
    return {
      all: songs.length,
      submitted: songs.filter((song) => song.status === "submitted").length,
      changes_requested: songs.filter((song) => song.status === "changes_requested").length,
      approved: songs.filter((song) => song.status === "approved").length,
      rejected: songs.filter((song) => song.status === "rejected").length,
      published: songs.filter((song) => song.status === "published").length,
    };
  }, [songs]);

  const visibleSongs = useMemo(() => {
    const query = search.trim().toLowerCase();

    return songs.filter((song) => {
      if (statusFilter !== "all" && song.status !== statusFilter) return false;
      if (!query) return true;

      return [song.title, song.artist, song.artist_profile?.name ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [songs, search, statusFilter]);

  const removableSongs = visibleSongs.filter(song => song.status === "published" || song.status === "rejected");
  const selectedRemovable = removableSongs.filter(song => selectedIds.includes(song.id));
  const allSelected = removableSongs.length > 0 && selectedRemovable.length === removableSongs.length;

  function toggleSelectAll() {
    setSelectedIds(current => allSelected
      ? current.filter(id => !removableSongs.some(song => song.id === id))
      : [...new Set([...current, ...removableSongs.map(song => song.id)])]);
  }
  function toggleSelection(id: string, checked: boolean) {
    setSelectedIds(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id));
  }
  function togglePreview(song: SubmissionSummary) {
    const preview = previewSongs.find((item) => item.id === song.id);
    if (preview) togglePlayPause(preview);
  }
  async function removeSelected() {
    if (!selectedIds.length || removing) return;
    const eligible = songs.filter(song => selectedIds.includes(song.id));
    if (eligible.some(song => song.status !== "published" && song.status !== "rejected")) {
      showToast("Only published or rejected songs can be removed");
      return;
    }
    setRemoving(true);
    try {
      const response = await fetch("/api/admin/song-reviews/batch-remove", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songIds: eligible.map(song => song.id) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to remove selected songs");
      const removed = new Set<string>(body.removedSongIds);
      if (currentSong && removed.has(currentSong.id)) closePlayer();
      setSongs(current => current.filter(song => !removed.has(song.id)));
      setSelectedIds(current => current.filter(id => !removed.has(id)));
      showToast(`Removed ${removed.size} from review queue`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Unable to remove songs");
    } finally { setRemoving(false); }
  }

  function showToast(message: string) {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(""), 2200);
  }

  async function openReview(songId: string) {
    try {
      setSelectedSongId(songId);
      setDetailsLoading(true);
      setDetails(null);
      setFeedback("");
      setError("");

      const response = await fetch(`/api/admin/song-reviews/${songId}`, {
        cache: "no-store",
      });
      const body = (await response.json().catch(() => ({}))) as DetailsResponse;

      if (!response.ok || !body.song) {
        throw new Error(body.error || "Failed to load submission details");
      }

      setDetails(body);
    } catch (loadError) {
      showToast(
        loadError instanceof Error
          ? loadError.message
          : "Failed to load submission details",
      );
      setSelectedSongId("");
    } finally {
      setDetailsLoading(false);
    }
  }

  function closeReview() {
    if (actionLoading) return;
    setSelectedSongId("");
    setDetails(null);
    setFeedback("");
  }

  async function runAction(action: ReviewAction) {
    const song = details?.song;
    if (!song || actionLoading) return;

    if (action === "request_changes" && !feedback.trim()) {
      showToast("Add review feedback first");
      return;
    }

    if (
      action === "reject" &&
      !window.confirm(
        details?.revision_pending
          ? `Reject the proposed changes to ${song.title}? The current version will remain unchanged.`
          : `Reject ${song.title}? The artist will not be able to resubmit it.`,
      )
    ) {
      return;
    }

    if (
      action === "publish" &&
      !window.confirm(`Publish ${song.title} to the public music library?`)
    ) {
      return;
    }

    try {
      setActionLoading(action);

      const response = await fetch(`/api/admin/song-reviews/${song.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, notes: feedback }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        song?: SubmissionSummary;
        review?: ReviewEvent;
        revision_applied?: boolean;
        revision_pending?: boolean;
        live_status?: ReviewStatus;
        error?: string;
      };

      if (!response.ok || !body.song) {
        throw new Error(body.error || "Failed to update submission");
      }

      if (details?.revision_pending) {
        await loadQueue();
        showToast(
          action === "approve"
            ? `${song.title}: Changes approved`
            : action === "reject"
              ? `${song.title}: Changes rejected`
              : `${song.title}: Changes requested`,
        );
        setSelectedSongId("");
        setDetails(null);
        setFeedback("");
        return;
      }

      setSongs((current) =>
        current.map((item) =>
          item.id === song.id ? { ...item, status: body.song!.status } : item,
        ),
      );

      showToast(`${song.title}: ${formatStatus(body.song.status)}`);

      if (action === "approve") {
        setDetails((current) => {
          if (!current?.song) return current;

          return {
            ...current,
            song: { ...current.song, status: body.song!.status },
            reviews: body.review
              ? [body.review, ...(current.reviews ?? [])]
              : current.reviews,
          };
        });
        setFeedback("");
        return;
      }

      setSelectedSongId("");
      setDetails(null);
      setFeedback("");
    } catch (actionError) {
      showToast(
        actionError instanceof Error
          ? actionError.message
          : "Failed to update submission",
      );
    } finally {
      setActionLoading(null);
    }
  }

  const song = details?.song;
  const selectedSummary = songs.find((item) => item.id === selectedSongId);
  const artist = details?.artist;
  const rights = details?.rights ?? null;
  const rightsHolders = details?.rights_holders ?? [];
  const credits = details?.credits ?? [];
  const reviews = details?.reviews ?? [];

  return (
    <AdminContentPage
      section="Database"
      label="Music Review"
      title="Music Review"
      description="Review artist submissions before they enter the Audioflume catalogue."
      compactHeader
      hideIntro
      contentAreaClassName="bg-[var(--backend-workspace-canvas)]"
    >
      {selectedSongId ? (
        <div className="grid gap-4">
          <button
            type="button"
            onClick={closeReview}
            disabled={Boolean(actionLoading)}
            className="filmwave-backend-button filmwave-backend-button-secondary w-fit"
          >
            Back to Queue
          </button>

          {detailsLoading ? (
            <PageLoading size={28} stroke={7} />
          ) : song ? (
            <>
              <section className="filmwave-backend-section">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-[1.25px] border-[var(--border-subtle)] px-5 py-4">
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      {artist?.name || song.artist}
                    </div>
                    <h2 className="filmwave-backend-section-title mt-1 flex items-center gap-1.5">
                      <span>{song.title}</span>
                      {selectedSummary?.license_type === "premium" ? <PremiumLabel /> : null}
                      {selectedSummary?.license_type === "premium" && typeof selectedSummary.premium_price_cents === "number" ? <span className="text-xs font-normal text-[var(--text-secondary)]">{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(selectedSummary.premium_price_cents / 100)} USD</span> : null}
                    </h2>
                  </div>
                  <StatusBadge status={song.status} />
                </div>

                <div className="grid gap-5 p-5">
                  {song.playback_url || song.audio_url ? (
                    <audio
                      controls
                      preload="metadata"
                      src={song.playback_url || song.audio_url || undefined}
                      className="w-full"
                    />
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
                    <DetailValue label="Duration" value={formatDuration(Number(song.duration))} />
                    <DetailValue label="BPM" value={song.bpm == null ? "—" : String(song.bpm)} />
                    <DetailValue label="Key" value={song.key ?? "—"} />
                    <DetailValue label="Instrumental" value={song.instrumental ? "Yes" : "No"} />
                    <DetailValue label="Explicit" value={song.explicit ? "Yes" : "No"} />
                    <DetailValue label="Uploaded" value={formatDate(song.created_at)} />
                  </div>

                  <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                    <TagGroup label="Genres" values={song.genres ?? []} />
                    <TagGroup label="Moods" values={song.moods ?? []} />
                    <TagGroup label="Regions" values={song.regions ?? []} />
                    <TagGroup label="Instruments" values={song.instruments ?? []} />
                    <TagGroup label="Build" values={song.builds ?? []} />
                    <TagGroup label="Vocals" values={song.vocals ?? []} />
                  </div>
                </div>
              </section>

              <section className="filmwave-backend-section">
                <div className="filmwave-backend-section-header-bordered">
                  <h3 className="filmwave-backend-section-title">Credits</h3>
                </div>
                <div className="p-5">
                  {credits.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)]">No credits supplied.</div>
                  ) : (
                    <div className="grid gap-2">
                      {credits.map((credit, index) => (
                        <div
                          key={credit.id ? `credit-${credit.id}` : `pending-credit-${index}`}
                          className="flex items-center justify-between gap-4 border-b-[1.25px] border-[var(--border-subtle)] py-2.5 last:border-b-0"
                        >
                          <span className="text-xs text-[var(--text-primary)]">
                            {credit.credit_name}
                          </span>
                          <span className="text-xs text-[var(--text-muted)]">
                            {credit.credit_role}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              <section className="filmwave-backend-section">
                <div className="filmwave-backend-section-header-bordered">
                  <h3 className="filmwave-backend-section-title">
                    Rights + ownership
                  </h3>
                  <span className="text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
                    {rights?.rights_confirmed ? "100% complete" : "Incomplete"}
                  </span>
                </div>

                <div className="grid gap-5 p-5">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <DetailValue label="Master owner" value={rights?.master_owner ?? "—"} />
                    <DetailValue label="Publishing owner" value={rights?.publishing_owner ?? "—"} />
                    <DetailValue label="PRO" value={rights?.pro_affiliation ?? "—"} />
                    <DetailValue
                      label="Copyright"
                      value={rights?.copyright_year == null ? "—" : String(rights.copyright_year)}
                    />
                    <DetailValue label="ISRC" value={rights?.isrc ?? "—"} />
                    <DetailValue label="ISWC" value={rights?.iswc ?? "—"} />
                  </div>

                  <div className="overflow-x-auto rounded-[7px] border-[1.25px] border-[var(--border)] bg-[var(--bg-primary)]">
                    <div className="grid min-w-[760px] grid-cols-[minmax(180px,1fr)_150px_100px_150px_150px] gap-3 border-b-[1.25px] border-[var(--border-subtle)] px-4 py-3 text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      <span>Rights holder</span>
                      <span>Rights</span>
                      <span>Share</span>
                      <span>PRO</span>
                      <span>IPI / CAE</span>
                    </div>
                    {rightsHolders.length === 0 ? (
                      <div className="px-4 py-4 text-xs text-[var(--text-muted)]">
                        No ownership splits supplied.
                      </div>
                    ) : (
                      rightsHolders.map((holder, index) => (
                        <div
                          key={holder.id ? `holder-${holder.id}` : `pending-holder-${index}`}
                          className="grid min-w-[760px] grid-cols-[minmax(180px,1fr)_150px_100px_150px_150px] gap-3 border-b-[1.25px] border-[var(--border-subtle)] px-4 py-3 text-xs last:border-b-0"
                        >
                          <span className="text-[var(--text-primary)]">{holder.holder_name}</span>
                          <span className="text-[var(--text-secondary)]">
                            {holder.rights_type === "both"
                              ? "Master + publishing"
                              : formatStatus(holder.rights_type as ReviewStatus)}
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            {holder.ownership_percent ?? 0}%
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            {holder.pro_affiliation || "—"}
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            {holder.ipi_cae_number || "—"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {rights?.notes ? (
                    <div className="rounded-[7px] bg-[var(--bg-secondary)] px-4 py-3 text-xs leading-5 text-[var(--text-secondary)]">
                      {rights.notes}
                    </div>
                  ) : null}
                </div>
              </section>

              {reviews.length > 0 ? (
                <section className="filmwave-backend-section">
                  <div className="filmwave-backend-section-header-bordered">
                    <h3 className="filmwave-backend-section-title">
                      Review history
                    </h3>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {reviews.map((review) => (
                      <div key={review.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-medium text-[var(--text-primary)]">
                            {formatStatus(review.action)}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {formatDate(review.created_at)}
                          </span>
                        </div>
                        {review.notes ? (
                          <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
                            {review.notes}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {song.status === "submitted" || song.status === "approved" ? (
                <section className="filmwave-backend-section p-5">
                  <label className="block">
                    <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      {song.status === "submitted" ? "Review feedback" : "Publish note (optional)"}
                    </span>
                    <textarea
                      value={feedback}
                      onChange={(event) => setFeedback(event.target.value)}
                      rows={4}
                      maxLength={4000}
                      disabled={Boolean(actionLoading)}
                      placeholder={
                        song.status === "submitted"
                          ? "Required when requesting changes. Optional when rejecting a track."
                          : "Optional internal note for this publish action."
                      }
                      className="filmwave-backend-textarea"
                    />
                  </label>

                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    {song.status === "submitted" ? (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(actionLoading)}
                          onClick={() => void runAction("request_changes")}
                          className="filmwave-backend-button filmwave-backend-button-secondary"
                        >
                          {actionLoading === "request_changes" ? "Saving..." : "Request Changes"}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(actionLoading)}
                          onClick={() => void runAction("reject")}
                          className="filmwave-backend-button filmwave-backend-button-danger"
                        >
                          {actionLoading === "reject" ? "Saving..." : "Reject"}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(actionLoading) || !rights?.rights_confirmed}
                          onClick={() => void runAction("approve")}
                          className="filmwave-backend-button filmwave-backend-button-primary"
                        >
                          {actionLoading === "approve" ? "Saving..." : "Approve"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(actionLoading) || !rights?.rights_confirmed}
                        onClick={() => void runAction("publish")}
                        className="filmwave-backend-button filmwave-backend-button-primary"
                      >
                        {actionLoading === "publish" ? "Publishing..." : "Publish"}
                      </button>
                    )}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>
      ) : (
        <>
          <section className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <BackendSearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search submissions"
              className="w-full max-w-[500px]"
            />

            <div className="flex shrink-0 flex-nowrap gap-2 overflow-x-auto">
              {FILTERS.map((filter) => {
                const active = statusFilter === filter.value;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setStatusFilter(filter.value)}
                    className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-[3px] border-[1.25px] px-3 text-[11px] font-medium transition ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-primary)]"
                        : "border-[var(--border)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:border-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span>{filter.label}</span>
                    <span className={active ? "opacity-70" : "text-[var(--text-muted)]"}>
                      {counts[filter.value]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="filmwave-backend-section">
            <div className="flex items-center justify-between gap-4 px-5 py-5">
              <div>
                <div className="text-base font-medium text-[var(--text-primary)]">
                  Review Queue
                </div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">
                  {visibleSongs.length} submission{visibleSongs.length === 1 ? "" : "s"}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <BackendCheckbox checked={allSelected} onChange={toggleSelectAll} disabled={!removableSongs.length || removing} compact size="sm" ariaLabel="Select all removable songs" />
                  Select all
                </label>
                {selectedIds.length > 0 && <button type="button" onClick={() => void removeSelected()} disabled={removing} className="filmwave-backend-button filmwave-backend-button-compact filmwave-backend-button-secondary">{removing ? "Removing..." : `Remove ${selectedIds.length} selected`}</button>}
              </div>
            </div>

            <div className="overflow-x-auto overflow-y-hidden border-t-[1.25px] border-[var(--border-subtle)]">
              <div className="min-w-[1140px]">
                {loading ? (
                  <div className="flex min-h-[180px] items-center justify-center px-5 text-xs text-[var(--text-muted)]">
                    <LoadingSpinner size={28} stroke={7} />
                  </div>
                ) : error ? (
                  <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 px-5 text-center text-xs text-[var(--text-secondary)]">
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={() => void loadQueue()}
                      className="filmwave-backend-button filmwave-backend-button-compact filmwave-backend-button-secondary"
                    >
                      Try again
                    </button>
                  </div>
                ) : visibleSongs.length === 0 ? (
                  <div className="flex min-h-[180px] items-center justify-center px-5 text-xs text-[var(--text-muted)]">
                    No submissions match this view.
                  </div>
                ) : (
                  <div>
                    {visibleSongs.map((item, index) => (
                      <div
                        key={item.id}
                        className="admin-song-row group/admin-song-row grid min-h-[76px] grid-cols-[24px_60px_minmax(220px,1.6fr)_76px_90px_76px_110px_124px_minmax(150px,auto)] items-center gap-4 px-6 text-xs transition hover:bg-[var(--bg-hover)]"
                        style={{
                          borderBottom:
                            index === visibleSongs.length - 1
                              ? "none"
                              : "1px solid var(--border-subtle)",
                        }}
                      >
                        <BackendCheckbox ariaLabel={`Select ${item.title}`} disabled={removing || (item.status !== "published" && item.status !== "rejected")} checked={selectedIds.includes(item.id)} onChange={checked => toggleSelection(item.id, checked)} compact size="sm" />
                        <div className="flex items-center">
                          <ReviewCover coverUrl={item.cover_url} title={item.title} playable={Boolean(item.audio_url)} playing={playingId === item.id} onPlay={() => togglePreview(item)} />
                        </div>

                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5 font-medium leading-tight text-[var(--text-primary)]">
                            <span className="min-w-0 truncate">{item.title}</span>
                            {item.license_type === "premium" ? <PremiumLabel /> : null}
                          </div>
                        </div>

                        <div className="text-[var(--text-secondary)]">
                          {formatDuration(Number(item.duration))}
                        </div>

                        <div className="text-[var(--text-secondary)]">
                          {item.key || "—"}
                        </div>

                        <div className="text-[var(--text-secondary)]">
                          {item.bpm == null ? "—" : item.bpm}
                        </div>

                        <div className="text-[var(--text-secondary)]">
                          {formatDate(item.created_at)}
                        </div>

                        <div className="flex min-w-0 items-center">
                          <StatusBadge status={item.status} />
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {item.status === "approved" ? (
                            <ApprovedSongPublishButton
                              songId={item.id}
                              songTitle={item.title}
                              onPublished={(songId) => {
                                setSongs((current) =>
                                  current.map((song) =>
                                    song.id === songId
                                      ? { ...song, status: "published" }
                                      : song,
                                  ),
                                );
                                showToast(`${item.title}: Published`);
                              }}
                              onError={showToast}
                            />
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void openReview(item.id)}
                            className="filmwave-backend-button filmwave-backend-button-compact filmwave-backend-button-secondary"
                          >
                            Review
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      <Toast message={toastMessage} />
    </AdminContentPage>
  );
}