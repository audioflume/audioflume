"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { CuratedPlaylistCard, CuratedPlaylistCardSkeleton } from "@/components/curated/CuratedPlaylistShelf";
import skeletonStyles from "@/components/FrontendSkeleton.module.css";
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
import type { CuratedPlaylistShelfState } from "@/lib/curatedPlaylistShelves";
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
  const [manualShelves, setManualShelves] = useState<CuratedPlaylistShelfState | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const [playlistRes, shelfRes] = await Promise.all([
          fetch("/api/curated-playlists"),
          fetch("/api/curated-playlist-shelves").catch(() => null),
        ]);

        const playlistData = await playlistRes.json();

        if (!playlistRes.ok) {
          throw new Error(playlistData?.error || "Failed to load playlists");
        }

        const shelfData: CuratedPlaylistShelfState | null = shelfRes?.ok
          ? await shelfRes.json().catch(() => null)
          : null;

        const visiblePlaylists: CuratedPlaylistWithBrowseAssignments[] =
          Array.isArray(playlistData)
            ? playlistData.filter((playlist) => !playlist.discover_section)
            : [];

        if (!cancelled) {
          setPlaylists(visiblePlaylists);
          setManualShelves(shelfData);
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

    return results.sort(sortNewestFirst);
  }, [
    playlists,
    searchQuery,
  ]);

  const hasActiveSearch = searchQuery.trim().length > 0;

  const { featured, collections } = useMemo(() => {
    const groups: { name: string; playlists: CuratedPlaylistWithBrowseAssignments[] }[] = [];
    if (hasActiveSearch) return { featured: [], collections: visiblePlaylists.length ? [{ name: "Search results", playlists: visiblePlaylists }] : [] };

    const byId = new Map(visiblePlaylists.map((playlist) => [playlist.id, playlist]));
    const selected = new Set<number>();
    const take = (candidates: CuratedPlaylistWithBrowseAssignments[], limit = Infinity) => {
      const result: CuratedPlaylistWithBrowseAssignments[] = [];
      for (const playlist of candidates) {
        if (result.length >= limit) break;
        if (selected.has(playlist.id)) continue;
        selected.add(playlist.id);
        result.push(playlist);
      }
      return result;
    };
    const manual = (key: "featured" | "popular" | "trending") => (manualShelves?.[key] ?? [])
      .map((item) => byId.get(item.playlist_id))
      .filter((playlist): playlist is CuratedPlaylistWithBrowseAssignments => Boolean(playlist));

    const featured = take([...manual("featured"), ...visiblePlaylists], 2);
    const addGroup = (name: string, candidates: CuratedPlaylistWithBrowseAssignments[], limit = Infinity) => {
      const playlists = take(candidates, limit);
      if (playlists.length) groups.push({ name, playlists });
    };
    addGroup("Recently curated", visiblePlaylists, 4);
    addGroup("Staff picks", manual("trending"));
    addGroup("Popular right now", manual("popular"));
    addGroup("More playlists", visiblePlaylists);
    return { featured, collections: groups };
  }, [hasActiveSearch, manualShelves, visiblePlaylists]);

  return (
    <main className={styles.page}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <h1 className={styles.playlistHeading}>Curated playlists made for the edit</h1>
      <div className={`${styles.stackedSectionRow} ${styles.firstSectionRow} filmwave-section-heading-row ${editorial.headingRow}`}>
        <h2 className={styles.stackedSectionHeading}>{hasActiveSearch ? "Search results" : "Featured playlists"}</h2>
        <div className={editorial.search} role="search">
          <input
            type="search"
            aria-label="Search playlists"
            placeholder="Search by playlist, genre, or keyword"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape") setSearchQuery(""); }}
          />
          {searchQuery && <button type="button" aria-label="Clear playlist search" onClick={() => setSearchQuery("")}><XIcon size={14} /></button>}
        </div>
      </div>

      {loading && (
        <div role="status" aria-label="Loading playlists">
          <div className={editorial.featuredGrid}>
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} className={editorial.featuredPlaceholder}><span className={`${skeletonStyles.block} ${skeletonStyles.cover}`} /></div>
            ))}
          </div>
          <div className={`${styles.playlistGrid} ${editorial.loadingGrid}`}>
            {Array.from({ length: 4 }, (_, index) => <CuratedPlaylistCardSkeleton key={index} squareMedia={false} />)}
          </div>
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

      {!loading && !error && featured.length > 0 && (
        <section className={editorial.featuredGrid} data-single={featured.length === 1 ? "true" : undefined} aria-label="Featured playlists">
          {featured.map((playlist, index) => (
            <CuratedPlaylistCard key={playlist.id} playlist={playlist} index={index}
              variant="editorial" featureArtworkUrl={playlist.feature_cover_image_url} />
          ))}
        </section>
      )}

      {!loading && !error && collections.map((group) => (
        <section key={group.name} aria-label={group.name}>
          {!hasActiveSearch && (
            <div className={`${styles.stackedSectionRow} filmwave-section-heading-row`}>
              <h2 className={styles.stackedSectionHeading}>{group.name}</h2>
            </div>
          )}
          <div className={styles.playlistGrid}>
            {group.playlists.map((playlist, index) => (
              <CuratedPlaylistCard key={playlist.id} playlist={playlist} index={index} variant="curatedPage" rectangularMedia />
            ))}
          </div>
        </section>
      ))}
      <div className={styles.footer}>
        <Footer showTopBorder={false} />
      </div>
    </main>
  );
}
