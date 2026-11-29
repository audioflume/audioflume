"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Song } from "@/lib/types";
import styles from "./PlaylistContributingArtists.module.css";

type ArtistProfile = {
  id: string;
  name: string;
  slug: string;
  profile_image_url: string | null;
  hero_image_url: string | null;
};

export default function PlaylistContributingArtists({ songs }: { songs: Song[] }) {
  const [profiles, setProfiles] = useState<ArtistProfile[]>([]);
  const artists = useMemo(() => {
    const byKey = new Map<string, { name: string; id?: string; slug?: string; count: number }>();
    for (const song of songs) {
      const name = song.artist?.trim();
      if (!name) continue;
      const key = song.artistId || song.artistSlug || name.toLowerCase();
      const existing = byKey.get(key);
      if (existing) existing.count += 1;
      else byKey.set(key, { name, id: song.artistId, slug: song.artistSlug, count: 1 });
    }
    return [...byKey.values()];
  }, [songs]);

  const hasProfiles = artists.some((artist) => artist.slug);
  useEffect(() => {
    if (!hasProfiles) return;
    const controller = new AbortController();
    fetch("/api/home-search-artists", { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.artists)) {
          setProfiles(data.artists);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hasProfiles]);

  if (!artists.length) return null;

  return (
    <section className={styles.section} aria-label="Artists who shaped this playlist">
      <h2>Artists who shaped this playlist</h2>
      <div className={styles.artists}>
        {artists.map((artist) => {
          const profile = artist.slug ? profiles.find((item) =>
            item.slug === artist.slug || (artist.id && item.id === artist.id)
          ) : undefined;
          const image = profile?.profile_image_url || profile?.hero_image_url;
          const content = (
            <>
              <span className={styles.portrait}>
                {image ? <img src={image} alt="" loading="lazy" /> : <span aria-hidden="true">{artist.name.slice(0, 1).toUpperCase()}</span>}
              </span>
              <span className={styles.copy}>
                <span className={styles.name}>{artist.name}</span>
                <span className={styles.count}>{artist.count} {artist.count === 1 ? "song" : "songs"}</span>
              </span>
            </>
          );
          return artist.slug ? (
            <Link key={artist.id || artist.slug} href={`/artists/${encodeURIComponent(artist.slug)}`} className={styles.artist}>{content}</Link>
          ) : (
            <div key={artist.id || artist.name} className={styles.artist}>{content}</div>
          );
        })}
        {Array.from({ length: Math.max(0, 8 - artists.length) }, (_, index) => (
          <div key={`preview-${index}`} className={styles.artist}>
            <span className={styles.portrait} aria-hidden="true">{String.fromCharCode(65 + index)}</span>
            <span className={styles.copy}>
              <span className={styles.name}>Artist {index + 1}</span>
              <span className={styles.count}>Placeholder</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
