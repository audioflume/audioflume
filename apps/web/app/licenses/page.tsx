"use client";

import skeletonStyles from "@/components/FrontendSkeleton.module.css";

import { useEffect, useState } from "react";
import Link from "next/link";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import { primaryPillButtonClass } from "@/components/uiClasses";
import Footer from "@/components/Footer";
import DownloadIcon from "@/components/icons/DownloadIcon";
import ChevronDownIcon from "@/components/icons/ChevronDownIcon";
import PlaybackStateIcon from "@/components/icons/PlaybackStateIcon";
import { useSongs } from "@/hooks/useSongs";
import { usePlayer } from "@/context/PlayerContext";
import { useAccountSession } from "@/context/AccountSessionContext";
import styles from "./licenses.module.css";

type License = {
  id: string;
  song_id: string;
  song_title: string;
  artist_name: string;
  cover_url: string | null;
  scope: string;
  license_label: string;
  issued_at: string;
};

function LicenseSkeleton() {
  return <section className={styles.list} role="status" aria-label="Loading licenses">
    <div className={styles.columnHeadings} aria-hidden="true"><span>Track</span><span>Artist</span><span>License</span><span>Issued</span><span>Reference</span><span /></div>
    {Array.from({ length: 8 }, (_, index) => <article className={styles.license} key={index} aria-hidden="true">
      <div className={styles.track}><span className={`${styles.artwork} ${skeletonStyles.block}`} /><div className={styles.trackCopy}><span className={skeletonStyles.block}>Song title</span></div></div>
      <div className={styles.artist}><span className={skeletonStyles.block}>Artist name</span></div>
      <div className={`${styles.coverage} ${styles.licenseDetail}`}><span className={skeletonStyles.block}>Online &amp; client projects</span></div>
      <div className={`${styles.issued} ${styles.licenseDetail}`}><span className={skeletonStyles.block}>Jan 1, 2026</span></div>
      <div className={`${styles.referenceCell} ${styles.licenseDetail}`}><span className={skeletonStyles.block}>Reference number</span></div>
      <span className={`${styles.download} ${skeletonStyles.block}`} /><span className={`${styles.download} ${styles.expand} ${skeletonStyles.block}`} />
    </article>)}
  </section>;
}

export default function MyLicensesPage() {
  const { isLoaded, userId } = useAccountSession();
  const { songs, loading: songsLoading } = useSongs();
  const { currentSong, isPlaying, togglePlayPause, setQueue } = usePlayer();
  const [result, setResult] = useState<{ owner: string; licenses: License[]; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [expandedLicenses, setExpandedLicenses] = useState<Set<string>>(() => new Set());
  async function downloadLicense(id: string) {
    if (downloading) return;
    setDownloading(id);
    setDownloadError("");
    try {
      const response = await fetch(`/api/account/licenses?download=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) throw new Error("Unable to download license.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `audioflume-license-${id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError("Unable to download the license. Please try again.");
    } finally {
      setDownloading(null);
    }
  }

  useEffect(() => {
    if (!isLoaded || !userId) return;
    const controller = new AbortController();
    let active = true;
    setResult(null);
    void (async () => {
      try {
        const response = await fetch("/api/account/licenses", { cache: "no-store", signal: controller.signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.licenses)) throw new Error("Unable to load licenses.");
        if (active) setResult({ owner: userId, licenses: payload.licenses });
      } catch {
        if (active) setResult({ owner: userId, licenses: [], error: "Unable to load licenses." });
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [isLoaded, userId, retry]);

  const current = result?.owner === userId ? result : null;
  const cleanQuery = query.trim().toLowerCase();
  const displayedLicenses = (current?.licenses ?? []).filter((license) =>
    !cleanQuery || [license.song_title, license.artist_name, license.scope, license.license_label, license.id,
      new Intl.DateTimeFormat("en-CA", { dateStyle: "medium" }).format(new Date(license.issued_at))]
      .join(" ").toLowerCase().includes(cleanQuery),
  );

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <GlobalMusicSearchField variant="utility" className="" clearButtonClassName=""
          value={query} onChange={setQuery} onClear={() => setQuery("")}
          placeholder="Search licenses" clearLabel="Clear license search" />
        <header className={styles.heading}>
          <div>
            <h1>My Licenses</h1>
          </div>
          {current && !current.error && <span className={styles.count}>{cleanQuery ? `${displayedLicenses.length} of ${current.licenses.length}` : current.licenses.length} {current.licenses.length === 1 ? "license" : "licenses"}</span>}
        </header>
      {!isLoaded ? <LicenseSkeleton /> : !userId ? (
        <Link href="/sign-in">Sign in to view your licenses</Link>
      ) : !current ? <LicenseSkeleton /> : current.error ? (
        <div role="alert" className={styles.empty}><h2>Couldn&apos;t load licenses</h2><p>{current.error}</p><button className={primaryPillButtonClass} type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>
      ) : current.licenses.length === 0 ? (
        <div className={styles.empty}><h2>No licenses yet</h2><p>Generate a license for a song to find it here.</p><Link href="/music" className={primaryPillButtonClass}>Explore music</Link></div>
      ) : displayedLicenses.length === 0 ? (
        <div className={styles.empty}><h2>No licenses found</h2><p>Try searching for a different song, artist or license reference.</p><button type="button" className={primaryPillButtonClass} onClick={() => setQuery("")}>Clear search</button></div>
      ) : (
        <section aria-label="Saved licenses" className={styles.list}>
          <div className={styles.columnHeadings} aria-hidden="true"><span>Track</span><span>Artist</span><span>License</span><span>Issued</span><span>Reference</span><span /></div>
          {downloadError && <p role="alert" className={styles.downloadError}>{downloadError}</p>}
          {displayedLicenses.map((license) => {
            const song = songs.find((item) => item.id === license.song_id);
            const playable = Boolean(song && (song.audioUrl || song.playbackUrl || song.hlsUrl));
            const playing = currentSong?.id === license.song_id && isPlaying;
            const expanded = expandedLicenses.has(license.id);
            return (
            <article key={license.id} className={styles.license} data-expanded={expanded} data-audio-preload-source={song?.playbackUrl || undefined}>
              <div className={styles.track}>
                <button type="button" className={`filmwave-song-cover ${styles.playCover}`} disabled={!playable} aria-label={`${playing ? "Pause" : "Play"} ${license.song_title}`} title={!playable ? (songsLoading ? "Loading song" : "Song unavailable") : undefined} onClick={() => {
                  if (!song || !playable) return;
                  setQueue(displayedLicenses.flatMap((item) => {
                    const track = songs.find((candidate) => candidate.id === item.song_id);
                    return track && (track.audioUrl || track.playbackUrl || track.hlsUrl) ? [track] : [];
                  }));
                  togglePlayPause(song);
                }}>
                  {license.cover_url ? <img src={license.cover_url} alt="" className={styles.artwork} /> : <span className={styles.artwork} aria-hidden="true" />}
                  <span className={`filmwave-song-play-overlay ${styles.playOverlay}${playing ? ` ${styles.playing}` : ""}`} aria-hidden="true"><span className="filmwave-song-play-button"><PlaybackStateIcon playing={playing} size={15} /></span></span>
                </button>
                <div className={styles.trackCopy}><h2 className="filmwave-song-title">{license.song_title}</h2></div>
              </div>
              <div className={styles.artist}><p>{license.artist_name}</p></div>
              <div className={`${styles.coverage} ${styles.licenseDetail}`}><span className={styles.detailLabel}>License</span><p>{license.scope} ({license.license_label})</p></div>
              <div className={`${styles.issued} ${styles.licenseDetail}`}><span className={styles.detailLabel}>Issued</span><p>{new Intl.DateTimeFormat("en-CA", { dateStyle: "medium" }).format(new Date(license.issued_at))}</p></div>
              <div className={`${styles.referenceCell} ${styles.licenseDetail}`}><span className={styles.detailLabel}>Reference</span><p className={styles.reference}>{license.id}</p></div>
              <button type="button" className={styles.download} onClick={() => void downloadLicense(license.id)} disabled={downloading !== null} aria-label={`Download license for ${license.song_title}`} title="Download license PDF"><DownloadIcon size={15} strokeWidth={1.6} /></button>
              <button type="button" className={`${styles.download} ${styles.expand}`} aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} license details for ${license.song_title}`} onClick={() => setExpandedLicenses((previous) => {
                const next = new Set(previous);
                if (next.has(license.id)) next.delete(license.id);
                else next.add(license.id);
                return next;
              })}><ChevronDownIcon size={13} strokeWidth={1.85} /></button>
            </article>
            );
          })}
        </section>
      )}
      </div>
      <Footer showTopBorder={false} />
    </main>
  );
}
