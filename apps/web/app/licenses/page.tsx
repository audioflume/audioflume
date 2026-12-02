"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import { primaryPillButtonClass } from "@/components/uiClasses";
import Footer from "@/components/Footer";
import { useAccountSession } from "@/context/AccountSessionContext";
import styles from "./licenses.module.css";

type License = {
  id: string;
  song_title: string;
  artist_name: string;
  cover_url: string | null;
  scope: string;
  license_label: string;
  issued_at: string;
};

export default function MyLicensesPage() {
  const { isLoaded, userId } = useAccountSession();
  const [result, setResult] = useState<{ owner: string; licenses: License[]; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");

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
            <p className={styles.description}>Your saved music licenses, all in one place.</p>
          </div>
          {current && !current.error && <span className={styles.count}>{cleanQuery ? `${displayedLicenses.length} of ${current.licenses.length}` : current.licenses.length} {current.licenses.length === 1 ? "license" : "licenses"}</span>}
        </header>
      {!isLoaded ? <p role="status">Loading licenses…</p> : !userId ? (
        <Link href="/sign-in">Sign in to view your licenses</Link>
      ) : !current ? <p role="status">Loading licenses…</p> : current.error ? (
        <div role="alert" className={styles.empty}><h2>Couldn&apos;t load licenses</h2><p>{current.error}</p><button className={primaryPillButtonClass} type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>
      ) : current.licenses.length === 0 ? (
        <div className={styles.empty}><h2>No licenses yet</h2><p>Generate a license for a song to find it here.</p><Link href="/music" className={primaryPillButtonClass}>Explore music</Link></div>
      ) : displayedLicenses.length === 0 ? (
        <div className={styles.empty}><h2>No licenses found</h2><p>Try searching for a different song, artist or license reference.</p><button type="button" className={primaryPillButtonClass} onClick={() => setQuery("")}>Clear search</button></div>
      ) : (
        <section aria-label="Saved licenses" className={styles.list}>
          <div className={styles.columnHeadings} aria-hidden="true"><span>Track</span><span>License</span><span>Issued</span></div>
          {displayedLicenses.map((license) => (
            <article key={license.id} className={styles.license}>
              <div className={styles.track}>
                {license.cover_url ? <img src={license.cover_url} alt="" className={styles.artwork} /> : <div className={styles.artwork} aria-hidden="true" />}
                <div className={styles.trackCopy}><h2 className="filmwave-song-title">{license.song_title}</h2><p className="filmwave-song-artist">{license.artist_name}</p></div>
              </div>
              <div><p>{license.scope}</p><p className={styles.secondary}>{license.license_label}</p></div>
              <div><p>{new Intl.DateTimeFormat("en-CA", { dateStyle: "medium" }).format(new Date(license.issued_at))}</p><p className={styles.reference}>Reference: {license.id}</p></div>
            </article>
          ))}
        </section>
      )}
      </div>
      <Footer showTopBorder={false} />
    </main>
  );
}
