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

// Temporary layout fixtures; remove after visual review.
const previewArtists = [
  {
    "name": "Marlowe Vale",
    "count": 3,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23344e41%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23d6a56b%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2224%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23d6a56b%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V56L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%23344e41%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23d6a56b%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  },
  {
    "name": "North of June",
    "count": 1,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23384658%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23b5c8cb%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2231%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23b5c8cb%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V58L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%23384658%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23b5c8cb%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  },
  {
    "name": "Soren Fields",
    "count": 4,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23672f38%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23dfb38c%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2238%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23dfb38c%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V60L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%23672f38%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23dfb38c%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  },
  {
    "name": "Vesper Atlas",
    "count": 2,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%2322232e%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23806ba5%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2245%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23806ba5%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V62L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%2322232e%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23806ba5%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  },
  {
    "name": "Cedar Static",
    "count": 6,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%236a7254%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23c4b99b%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2252%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23c4b99b%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V64L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%236a7254%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23c4b99b%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  },
  {
    "name": "Luma Coast",
    "count": 2,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23145b65%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23e6a18b%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2259%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23e6a18b%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V66L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%23145b65%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23e6a18b%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  },
  {
    "name": "Ellis Grey",
    "count": 5,
    "image": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23383838%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23b5aaa0%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20fill%3D%22url(%23g)%22%2F%3E%3Ccircle%20cx%3D%2266%22%20cy%3D%2228%22%20r%3D%2222%22%20fill%3D%22%23b5aaa0%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M0%2096V68L28%2043%2054%2075%2077%2038%2096%2061V96Z%22%20fill%3D%22%23383838%22%2F%3E%3Cpath%20d%3D%22M0%2096L35%2062%2060%2083%2096%2054V96Z%22%20fill%3D%22%23b5aaa0%22%20opacity%3D%22.4%22%2F%3E%3C%2Fsvg%3E"
  }
];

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
        {previewArtists.slice(0, Math.max(0, 8 - artists.length)).map((artist) => (
          <div key={`preview-${artist.name}`} className={styles.artist} data-preview-artist>
            <span className={styles.portrait}>
              <img src={artist.image} alt="" />
            </span>
            <span className={styles.copy}>
              <span className={styles.name}>{artist.name}</span>
              <span className={styles.count}>{artist.count} {artist.count === 1 ? "song" : "songs"}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
