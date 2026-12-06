"use client";

import { useState, type ReactNode } from "react";
import PauseIcon from "@/components/icons/PauseIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import styles from "./ArtistOnboardingScene.module.css";

export default function ArtistOnboardingOrbit({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);

  return (
    <>
      <div className={styles.artworkMask} aria-hidden="true" data-paused={paused}>
        <div className={styles.orbit}>{children}</div>
      </div>
      <button
        type="button"
        className={styles.animationToggle}
        aria-label={paused ? "Resume artwork animation" : "Pause artwork animation"}
        title={paused ? "Resume animation" : "Pause animation"}
        onClick={() => setPaused(current => !current)}
      >
        {paused ? <PlayIconSmall size={16} /> : <PauseIcon size={16} />}
      </button>
    </>
  );
}
