import type { ReactNode } from "react";
import styles from "./ArtistOnboardingScene.module.css";

export default function ArtistOnboardingOrbit({ children }: { children: ReactNode }) {
  return (
    <div className={styles.artworkMask} aria-hidden="true">
      <div className={styles.orbit}>{children}</div>
    </div>
  );
}
