"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { CuratedPlaylistCard, CuratedPlaylistCardSkeleton } from "@/components/curated/CuratedPlaylistShelf";
import XIcon from "@/components/icons/XIcon";
import Footer from "@/components/Footer";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import styles from "../discover3/Discover3.module.css";
import editorial from "./EditorialPlaylistPage.module.css";
import { MusicLibraryEmptyState } from "@filmwave/shared";
import type {
  CuratedPlaylist,
} from "@/lib/curatedPlaylists";
import type {
  CuratedBrowseAssignment,
} from "@/lib/curatedBrowseTaxonomy";
import "../home-page.css";

type CuratedPlaylistWithBrowseAssignments = CuratedPlaylist & {
  browse_assignments?: CuratedBrowseAssignment[];
};

function sortNewestFirst(a: CuratedPlaylist, b: CuratedPlaylist) {
  const aTime = a.created_at ? Date.parse(a.created_at) : 0;
  const bTime = b.created_at ? Date.parse(b.created_at) : 0;

  if (aTime !== bTime) return bTime - aTime;
  return b.id - a.id;
}

export default function CuratedPlaylistsPage() {
  const [playlists, setPlaylists] = useState<CuratedPlaylistWithBrowseAssignments[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "name">("newest");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const playlistRes = await fetch("/api/curated-playlists");

        const playlistData = await playlistRes.json();

        if (!playlistRes.ok) {
          throw new Error(playlistData?.error || "Failed to load playlists");
        }

        const visiblePlaylists: CuratedPlaylistWithBrowseAssignments[] =
          Array.isArray(playlistData)
            ? playlistData.filter((playlist) => !playlist.discover_section)
            : [];

        if (!cancelled) {
          setPlaylists(visiblePlaylists);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load curated playlists",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const visiblePlaylists = useMemo(() => {
    const normalizedSearchQuery = searchQuery.trim().toLowerCase();
    const results = normalizedSearchQuery
      ? playlists.filter((playlist) =>
          [playlist.name, playlist.description, playlist.kicker].some((value) =>
            String(value || "")
              .toLowerCase()
              .includes(normalizedSearchQuery),
          ),
        )
      : [...playlists];

    return results.sort(
      sortOrder === "name"
        ? (a, b) => a.name.localeCompare(b.name) || sortNewestFirst(a, b)
        : sortNewestFirst,
    );
  }, [
    playlists,
    searchQuery,
    sortOrder,
  ]);

  const hasActiveSearch = searchQuery.trim().length > 0;

  return (
    <main className={styles.page}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <div className={`${styles.stackedSectionRow} ${styles.firstSectionRow} filmwave-section-heading-row ${editorial.headingRow}`}>
        <div className={editorial.heading}>
          <h1 className={styles.stackedSectionHeading}>Curated playlists</h1>
          {!loading && !error && <span className={editorial.count}>{visiblePlaylists.length} {visiblePlaylists.length === 1 ? "playlist" : "playlists"}</span>}
        </div>
        <div className={editorial.controls}>
          <div className={editorial.search} role="search">
            <input
              type="search"
              aria-label="Search playlists"
              placeholder="Search playlists"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Escape") setSearchQuery(""); }}
            />
            {searchQuery && <button type="button" aria-label="Clear playlist search" onClick={() => setSearchQuery("")}><XIcon size={14} /></button>}
          </div>
          <label className={editorial.sort}>
            <span>Sort by</span>
            <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value === "name" ? "name" : "newest")}>
              <option value="newest">Newest</option>
              <option value="name">A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {loading && (
        <div className={styles.playlistGrid} role="status" aria-label="Loading playlists">
          {Array.from({ length: 8 }, (_, index) => <CuratedPlaylistCardSkeleton key={index} squareMedia={false} />)}
        </div>
      )}

      {!loading && error && <div className={editorial.message}>{error}</div>}
      {!loading && !error && playlists.length === 0 && (
        <div className={editorial.message}>
          No curated playlists have been published yet. Visit the admin{" "}
          <Link href="/admin/playlist-manager" className="font-medium text-[var(--text-primary)] underline">Playlist Manager</Link>.
        </div>
      )}
      {!loading && !error && playlists.length > 0 && hasActiveSearch && visiblePlaylists.length === 0 && (
        <MusicLibraryEmptyState title="No playlists found" description="Search for something different." />
      )}

      {!loading && !error && visiblePlaylists.length > 0 && (
        <section className={styles.playlistGrid} aria-label="Curated playlists">
          {visiblePlaylists.map((playlist, index) => (
            <CuratedPlaylistCard key={playlist.id} playlist={playlist} index={index} variant="curatedPage" rectangularMedia />
          ))}
        </section>
      )}
      <div className={styles.footer}>
        <Footer showTopBorder={false} />
      </div>
    </main>
  );
}
