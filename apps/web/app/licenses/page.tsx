"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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

  return (
    <main className={styles.page}>
      <h1>My Licenses</h1>
      <p className={styles.description}>Your saved music licenses, all in one place.</p>
      {!isLoaded ? <p role="status">Loading licenses…</p> : !userId ? (
        <Link href="/sign-in">Sign in to view your licenses</Link>
      ) : !current ? <p role="status">Loading licenses…</p> : current.error ? (
        <div role="alert"><p>{current.error}</p><button type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>
      ) : current.licenses.length === 0 ? (
        <div className={styles.empty}><h2>No licenses yet</h2><p>Generate a license for a song to find it here.</p><Link href="/music">Explore music</Link></div>
      ) : (
        <section aria-label="Saved licenses" className={styles.list}>
          {current.licenses.map((license) => (
            <article key={license.id} className={styles.license}>
              <div className={styles.track}>
                {license.cover_url ? <img src={license.cover_url} alt="" className={styles.artwork} /> : <div className={styles.artwork} aria-hidden="true" />}
                <div><h2>{license.song_title}</h2><p>{license.artist_name}</p></div>
              </div>
              <div><p>{license.scope}</p><p className={styles.secondary}>{license.license_label}</p></div>
              <div><p>Issued {new Intl.DateTimeFormat("en-CA", { dateStyle: "medium" }).format(new Date(license.issued_at))}</p><p className={styles.reference}>Reference: {license.id}</p></div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
