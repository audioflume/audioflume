"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import CuratedPlaylistShelf, { CuratedPlaylistCardSkeleton } from "@/components/curated/CuratedPlaylistShelf";
import shelfStyles from "@/components/curated/CuratedPlaylistShelf.module.css";
import CuratedFeatureFilters, { getCuratedGroupId } from "./CuratedFeatureFilters";
import Footer from "@/components/Footer";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import CatalogueHeadingSearch from "@/components/CatalogueHeadingSearch";
import styles from "../artist2/page.module.css";
import { MusicLibraryEmptyState } from "@filmwave/shared";
import type {
  CuratedBrowseTag,
  CuratedPlaylist,
} from "@/lib/curatedPlaylists";
import type {
  CuratedBrowseAssignment,
  CuratedBrowseTaxonomy,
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

function CuratedPlaylistsLoadingSkeleton() {
  return (
    <div className={shelfStyles.shelf} aria-label="Loading playlists">
      <div className={shelfStyles.viewport}>
        <div className={`flex overflow-hidden ${shelfStyles.scroller}`}>
          {Array.from({ length: 4 }, (_, index) => (
            <CuratedPlaylistCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function CuratedPlaylistsPage() {
  const [playlists, setPlaylists] = useState<CuratedPlaylistWithBrowseAssignments[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [browseTaxonomy, setBrowseTaxonomy] = useState<CuratedBrowseTaxonomy | null>(null);
  const [manualShelves, setManualShelves] = useState<CuratedPlaylistShelfState | null>(null);
  const [activeBrowseFilter, setActiveBrowseFilter] = useState<CuratedBrowseTag | null>(null);
  const [activeSubcategoryId, setActiveSubcategoryId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const [playlistRes, taxonomyRes, shelfRes] = await Promise.all([
          fetch("/api/curated-playlists"),
          fetch("/api/curated-browse-taxonomy"),
          fetch("/api/curated-playlist-shelves").catch(() => null),
        ]);

        const playlistData = await playlistRes.json();
        const taxonomyData = await taxonomyRes.json();

        if (!playlistRes.ok) {
          throw new Error(playlistData?.error || "Failed to load playlists");
        }

        if (!taxonomyRes.ok) {
          throw new Error(taxonomyData?.error || "Failed to load browse subcategories");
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
          setBrowseTaxonomy(taxonomyData);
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

  const groupedPlaylists = useMemo(() => {
    const groups: { name: string; playlists: CuratedPlaylistWithBrowseAssignments[] }[] = [];
    if (activeBrowseFilter) {
      const activeFilter = browseTaxonomy?.filters.find((filter) => filter.value === activeBrowseFilter);
      if (!activeFilter) return groups;
      const filtered = visiblePlaylists.filter((playlist) => playlist.browse_tags.includes(activeBrowseFilter));
      const assignedIds = new Set<number>();
      for (const subcategory of activeFilter.subcategories) {
        if (activeSubcategoryId !== null && subcategory.id !== activeSubcategoryId) continue;
        const matching = filtered.filter((playlist) => (playlist.browse_assignments ?? []).some(
          (assignment) => assignment.browse_filter === activeBrowseFilter && assignment.subcategory_id === subcategory.id,
        )).sort((a, b) => a.position - b.position);
        if (matching.length) {
          groups.push({ name: subcategory.label, playlists: matching });
          matching.forEach((playlist) => assignedIds.add(playlist.id));
        }
      }
      if (activeSubcategoryId === null) {
        const more = filtered.filter((playlist) => !assignedIds.has(playlist.id)).sort((a, b) => a.position - b.position);
        if (more.length) groups.push({ name: "More", playlists: more });
      }
      return groups;
    }

    if (hasActiveSearch) return visiblePlaylists.length ? [{ name: "Search Results", playlists: visiblePlaylists }] : [];

    const byId = new Map(visiblePlaylists.map((playlist) => [playlist.id, playlist]));
    const getManualPlaylists = (key: "popular" | "trending") => (manualShelves?.[key] ?? [])
      .map((item) => byId.get(item.playlist_id))
      .filter((playlist): playlist is CuratedPlaylistWithBrowseAssignments => Boolean(playlist));
    const popular = getManualPlaylists("popular");
    const newlyAdded = visiblePlaylists.slice(0, 10);
    const trending = getManualPlaylists("trending");
    if (popular.length) groups.push({ name: "Popular Right Now", playlists: popular });
    if (newlyAdded.length) groups.push({ name: "Newly Added", playlists: newlyAdded });
    if (trending.length) groups.push({ name: "Staff Picks", playlists: trending });
    const shown = new Set(groups.flatMap((group) => group.playlists.map((playlist) => playlist.id)));
    const more = visiblePlaylists.filter((playlist) => !shown.has(playlist.id));
    if (more.length) groups.push({ name: "More Playlists", playlists: more });
    return groups;
  }, [activeBrowseFilter, activeSubcategoryId, browseTaxonomy, hasActiveSearch, manualShelves, visiblePlaylists]);

  return (
    <main className={`${styles.page} artist2-page-root`}>
      <div className={styles.searchbarBackground}>
        <GlobalSearchBar musicFieldStyle darkSimilarButton />
      </div>
      <div className={styles.content}>
        <CatalogueHeadingSearch
          title="Curated playlists made for the edit."
          description="A highly curated collection of playlists built around moods, genres, scenes, and production styles."
          placeholder="search by playlist, genre, or keyword"
          searchLabel="Search playlists"
          query={searchQuery}
          onQueryChange={setSearchQuery}
        />
          {!loading && !error && playlists.length > 0 && (
            <CuratedFeatureFilters
              activeFilter={activeBrowseFilter}
              activeSubcategoryId={activeSubcategoryId}
              browseTaxonomy={browseTaxonomy}
              onFilterChange={setActiveBrowseFilter}
              onSubcategoryChange={setActiveSubcategoryId}
              showSearch={false}
              showDescription={false}
            />
          )}
          {loading && <CuratedPlaylistsLoadingSkeleton />}

          {!loading && error && (
            <div className="mt-8 rounded-[18px] border border-[var(--border)] bg-[var(--bg-secondary)] p-8 text-[var(--text-secondary)]">
              {error}
            </div>
          )}

          {!loading && !error && playlists.length === 0 && (
            <div className="mt-8 rounded-[18px] border border-[var(--border)] bg-[var(--bg-secondary)] p-8 text-[var(--text-secondary)]">
              No curated playlists have been published yet. Visit the admin{" "}
              <Link
                href="/admin/playlist-manager"
                className="font-medium text-[var(--text-primary)] underline"
              >
                Playlist Manager
              </Link>
              .
            </div>
          )}

          {!loading &&
            !error &&
            playlists.length > 0 &&
            (hasActiveSearch || activeBrowseFilter) &&
            groupedPlaylists.length === 0 && (
              <MusicLibraryEmptyState
                title="No playlists found"
                description={hasActiveSearch ? "Search for something different." : "No playlists are assigned to this filter yet."}
              />
            )}

          {!loading &&
            !error &&
            groupedPlaylists.map((group) => (
              <div key={`${activeBrowseFilter ?? "all"}:${group.name}`} id={getCuratedGroupId(group.name)} className="scroll-mt-28">
                <CuratedPlaylistShelf
                  title={group.name}
                  playlists={group.playlists}
                  cardVariant="curatedPage"
                  className="mt-[calc(clamp(34px,3vw,48px)+20px)]"
                />
              </div>
            ))}

      </div>
      <Footer showTopBorder={false} />
    </main>
  );
}
