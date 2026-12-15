import type { CSSProperties, ReactNode } from "react";
import { AudioflumeMark } from "@/components/LifetimeAccessCard";
import { supabaseServer } from "@/lib/supabaseServer";
import styles from "./ArtistOnboardingScene.module.css";
import ArtistOnboardingOrbit from "./ArtistOnboardingOrbit";

async function getArtwork() {
  try {
    const [songs, artists] = await Promise.all([
      supabaseServer.from("songs").select("cover_url").eq("status", "published").not("cover_url", "is", null).limit(80),
      supabaseServer.from("artists").select("profile_image_url, hero_image_url").eq("status", "approved").limit(24),
    ]);
    const covers = (songs.data ?? []).map(row => row.cover_url);
    const portraits = (artists.data ?? []).map(row => row.profile_image_url || row.hero_image_url);
    const combined = [...new Set([...portraits, ...covers].filter((url): url is string => typeof url === "string" && /^https:\/\//i.test(url)))];
    return combined.slice(0, 30);
  } catch {
    return [];
  }
}

export default async function ArtistOnboardingScene({ title, children, showMark = true }: { title?: string; children: ReactNode; showMark?: boolean }) {
  const artwork = await getArtwork();

  return (
    <section className={styles.scene}>
      {artwork.length > 0 && <ArtistOnboardingOrbit>
          {Array.from({ length: 30 }, (_, index) => {
            const ring = index < 11 ? 0 : index < 21 ? 1 : 2;
            const slot = ring === 0 ? index : ring === 1 ? index - 11 : index - 21;
            const count = ring === 0 ? 11 : ring === 1 ? 10 : 9;
            const angle = (slot / count) * Math.PI * 2 + ring * .45;
            const radius = [46, 34, 23][ring] + Math.sin(index * 2.4) * 2;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            return (
              <img
                key={index}
                className={styles.artwork}
                src={artwork[index % artwork.length]}
                alt=""
                draggable={false}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                style={{
                  "--art-x": x.toFixed(3) + "%",
                  "--art-y": y.toFixed(3) + "%",
                  "--art-size": [10, 7, 4.5][ring] + (index % 3) * .6 + "%",
                  "--art-rotation": ((index * 37) % 76 - 38) + "deg",
                  "--art-opacity": [0.92, 0.72, 0.4][ring],
                } as CSSProperties}
              />
            );
          })}
      </ArtistOnboardingOrbit>}
      <div className={styles.content}>
        {showMark && <AudioflumeMark className={styles.mark} />}
        {title && <h1 className={styles.title}>{title}</h1>}
        <div className={styles.form}>{children}</div>
      </div>
    </section>
  );
}
