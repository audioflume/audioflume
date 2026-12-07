"use client";

import { useCmsSectionCollapsed } from "./useCmsSectionCollapsed";
import Image from "next/image";
import { useEffect, useState } from "react";
import AdminArtistShelfPickerModal from "@/components/admin/AdminArtistShelfPickerModal";
import { PLAYLIST_MANAGER_GRID_CLASS, PlaylistManagerCollapsibleSection } from "@/components/admin/AdminPlaylistManagerShared";
import { BackendButton } from "@/components/backend/BackendControls";
import PlusIcon from "@/components/icons/PlusIcon";
import Toast from "@/components/Toast";

type Artist = {
  id: string;
  name: string;
  slug: string;
  profile_image_url: string | null;
  hero_image_url: string | null;
};

const API = "/api/admin/artist-directory-feature";

export default function AdminArtistDirectoryFeatureView() {
  const [artist, setArtist] = useState<Artist | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useCmsSectionCollapsed("artists:featured-artists");
  const [toast, setToast] = useState("");

  async function refresh() {
    const response = await fetch(API, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Failed to load featured artist");
    setArtist(data.artist ?? null);
  }

  useEffect(() => {
    let active = true;
    fetch(API, { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to load featured artist");
        if (active) setArtist(data.artist ?? null);
      })
      .catch(error => { if (active) setToast(error instanceof Error ? error.message : "Unable to load featured artist"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(artistId: string | null) {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch(API, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artist_id: artistId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save featured artist");
      await refresh();
      setPickerOpen(false);
      setToast(artistId ? "Featured artist updated" : "Featured artist removed");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to save featured artist");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PlaylistManagerCollapsibleSection
        title="Featured Artists"
        subtitle={loading ? "Loading..." : artist ? "1 artist" : "0 artists"}
        collapsed={collapsed}
        onToggle={toggleCollapsed}
        wrapHeader
        wrapActions
        actions={
          <BackendButton
            type="button"
            disabled={saving || loading}
            onClick={() => setPickerOpen(true)}
          >
            <PlusIcon size={12} />
            <span>Add</span>
          </BackendButton>
        }
      >
        {loading ? (
          <div className="min-h-[120px] animate-pulse bg-[var(--bg-tertiary)]" />
        ) : artist ? (
          <div className={PLAYLIST_MANAGER_GRID_CLASS}>
            <article className="admin-cover-hover group relative min-w-0">
              <div className="relative aspect-[16/9] overflow-hidden bg-[var(--bg-tertiary)]">
                {artist.hero_image_url ? (
                  <Image
                    src={artist.hero_image_url}
                    alt={artist.name}
                    fill
                    sizes="(min-width: 1280px) 20vw, (min-width: 768px) 33vw, 50vw"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-medium text-[var(--text-muted)]">
                    No feature image
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void save(null)}
                  disabled={saving}
                  className="absolute right-2 top-2 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-primary)] text-lg font-light leading-none text-[var(--text-secondary)] opacity-0 transition hover:bg-[color-mix(in_srgb,var(--bg-primary)_90%,var(--danger)_10%)] hover:text-[var(--danger)] group-hover:opacity-100"
                  aria-label={`Remove ${artist.name} from Featured Artists`}
                  title="Remove from Featured Artists"
                >
                  ×
                </button>
              </div>
              <div className="mt-2.5 min-w-0">
                <h4 className="truncate text-[13px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                  {artist.name}
                </h4>
                <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                  /artists/{artist.slug}
                </p>
              </div>
            </article>
          </div>
        ) : (
          <div className="flex min-h-[120px] items-center justify-center border-[1.25px] border-dashed border-[var(--border)] px-6 text-center text-xs text-[var(--text-secondary)]">
            Add an artist to the Artists page featured block.
          </div>
        )}
      </PlaylistManagerCollapsibleSection>
      {pickerOpen && (
        <AdminArtistShelfPickerModal
          isOpen
          existingIds={[]}
          maxSelections={1}
          saving={saving}
          onClose={() => setPickerOpen(false)}
          onAdd={ids => void save(ids[0])}
        />
      )}
      <Toast message={toast} bottomOffset="24px" />
    </>
  );
}
