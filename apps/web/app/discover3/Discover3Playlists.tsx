"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CuratedPlaylistCard, CuratedPlaylistCardSkeleton } from "@/components/curated/CuratedPlaylistShelf";
import type { CuratedPlaylist } from "@/lib/curatedPlaylists";
import styles from "./Discover3.module.css";

export default function Discover3Playlists({ source, showHeading = true }: { source?: { playlists: CuratedPlaylist[]; loading: boolean }; showHeading?: boolean } = {}) {
  const [fetchedPlaylists, setPlaylists] = useState<CuratedPlaylist[]>([]);
  const [fetchLoading, setLoading] = useState(true);
  const playlists = source?.playlists ?? fetchedPlaylists;
  const loading = source?.loading ?? fetchLoading;
  const hasSource = source !== undefined;
  const [error, setError] = useState(false);

  useEffect(() => {
    if (hasSource) return;
    const controller = new AbortController();
    fetch("/api/curated-playlists", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load curated playlists");
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const available: CuratedPlaylist[] = Array.isArray(data) ? data.filter((playlist) => !playlist.discover_section) : [];
        setPlaylists(available.sort((a, b) => {
          const aTime = a.created_at ? Date.parse(a.created_at) : 0;
          const bTime = b.created_at ? Date.parse(b.created_at) : 0;
          return aTime !== bTime ? bTime - aTime : b.id - a.id;
        }).slice(0, 8));
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [hasSource]);

  return (
    <section aria-label="Curated playlists">
      {showHeading ? <h2 className={`${styles.playlistHeading} discover3-heading-scope`}>
        <Link className="discover2-watching-heading-link" href="/curated-playlists" aria-label="Explore curated playlists">
          <span className="discover2-watching-heading-default" aria-hidden="true">Curated playlists made for the edit</span>
          <span className="discover2-watching-heading-hover" aria-hidden="true">
            Explore curated playlists
            <svg className="discover2-watching-heading-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true">
              <path d="M4 21 19 5M4 5h15v15" />
            </svg>
          </span>
        </Link>
      </h2> : null}
      {loading ? (
        <div className={styles.playlistGrid} role="status" aria-label="Loading playlists">
          {Array.from({ length: 8 }, (_, index) => <CuratedPlaylistCardSkeleton key={index} />)}
        </div>
      ) : error ? (
        <div className={styles.songRows}>
          <div className={styles.loading} role="status">Unable to load curated playlists.</div>
        </div>
      ) : (
        <div className={styles.playlistGrid}>
          {playlists.slice(0, 8).map((playlist, index) => (
            <CuratedPlaylistCard key={playlist.id} playlist={playlist} index={index} variant="curatedPage" />
          ))}
        </div>
      )}
    </section>
  );
}
