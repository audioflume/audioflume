"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./ArtistOnboardingScene.module.css";

export default function ArtistOnboardingOrbit({ children }: { children: ReactNode }) {
  const orbitRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const orbit = orbitRef.current;
    if (!orbit) return;

    let cancelled = false;
    const images = Array.from(orbit.querySelectorAll("img"));
    const pending = images.map(async (image) => {
      try {
        await image.decode();
      } catch {
        if (!cancelled) image.hidden = true;
      }
    });

    void Promise.all(pending).then(() => {
      if (!cancelled) setReady(true);
    });

    return () => { cancelled = true; };
  }, []);

  return (
    <div className={styles.artworkMask} aria-hidden="true" data-ready={ready}>
      <div ref={orbitRef} className={styles.orbit}>{children}</div>
    </div>
  );
}
