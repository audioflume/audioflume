"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./ArtistOnboardingScene.module.css";

export default function ArtistOnboardingOrbit({ children }: { children: ReactNode }) {
  const orbitRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [skipReveal, setSkipReveal] = useState(false);

  useEffect(() => {
    const orbit = orbitRef.current;
    if (!orbit) return;

    let cancelled = false;
    let wasHidden = document.hidden;
    const trackVisibility = () => {
      if (document.hidden) wasHidden = true;
    };
    document.addEventListener("visibilitychange", trackVisibility);

    const cleanups: (() => void)[] = [];
    const images = Array.from(orbit.querySelectorAll("img"));
    const pending = images.map(image => new Promise<void>(resolve => {
      const finish = () => {
        image.removeEventListener("load", finish);
        image.removeEventListener("error", finish);
        if (!cancelled && !image.naturalWidth) image.hidden = true;
        resolve();
      };
      image.addEventListener("load", finish);
      image.addEventListener("error", finish);
      cleanups.push(finish);
      if (image.complete) finish();
    }));

    void Promise.all(pending).then(() => {
      if (!cancelled) {
        setSkipReveal(wasHidden || document.hidden);
        setReady(true);
      }
      document.removeEventListener("visibilitychange", trackVisibility);
    });

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", trackVisibility);
      cleanups.forEach(cleanup => cleanup());
    };
  }, []);

  return (
    <div className={styles.artworkMask} aria-hidden="true" data-ready={ready} data-skip-reveal={skipReveal}>
      <div ref={orbitRef} className={styles.orbit}>{children}</div>
    </div>
  );
}
