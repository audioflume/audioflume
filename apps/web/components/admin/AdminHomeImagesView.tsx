"use client";

import { useCmsSectionCollapsed } from "./useCmsSectionCollapsed";
import { useEffect, useState } from "react";
import AdminImageUpload from "@/components/admin/AdminImageUpload";
import { PlaylistManagerCollapsibleSection } from "@/components/admin/AdminPlaylistManagerShared";
import Toast from "@/components/Toast";

type Images = { hero: string; lowerBanner: string };

export default function AdminHomeImagesView() {
  const [images, setImages] = useState<Images | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [collapsed, toggleCollapsed] = useCmsSectionCollapsed("home:images");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetch("/api/home-images", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load homepage images");
        setImages(body as Images);
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : "Unable to load images";
        setLoadError(message);
        setToast(message);
      })
      .finally(() => setLoading(false));
  }, []);

  async function save(key: keyof Images, url: string) {
    if (!images || saving) return;
    const next = { ...images, [key]: url };
    setSaving(true);
    try {
      const response = await fetch("/api/home-images", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to save image");
      setImages(result);
      setToast("Homepage image updated");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Failed to save image");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PlaylistManagerCollapsibleSection
        title="Homepage Images"
        subtitle=""
        collapsed={collapsed}
        onToggle={toggleCollapsed}
        wrapHeader
      >
        {loading ? <div className="min-h-[120px] animate-pulse bg-[var(--bg-tertiary)]" /> : loadError ? <p className="py-4 text-xs text-[var(--danger)]">{loadError}</p> : images ? (
          <div className="inline-flex max-w-full flex-wrap items-start gap-8">
            <div className="w-[112px] shrink-0">
              <AdminImageUpload
                currentUrl={images.hero}
                onUploaded={(url) => void save("hero", url)}
                target="home"
                slug="top-hero-banner"
                variant="hero"
                allowRemove={false}
                showUrlInput={false}
                title="Hero Banner"
                titleBelowPreview
                titleBelowPreviewClassName="text-[11px] font-normal text-[var(--text-muted)]"
                dropDescription="The full-width image behind the main homepage headline."
              />
            </div>
          </div>
        ) : null}
        {saving && <p className="mt-3 text-xs text-[var(--text-muted)]">Saving image…</p>}
      </PlaylistManagerCollapsibleSection>
      <Toast message={toast} bottomOffset="24px" />
    </>
  );
}
