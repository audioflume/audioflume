import Link from "next/link";
import styles from "./Explore.module.css";
import artistStyles from "../discover3/Discover3.module.css";

export default function DiscoverModeNav({ active }: { active: "discover" | "explore" }) {
  return (
    <nav className={`${styles.modeNav}${active === "explore" ? ` ${styles.overlayNav}` : ""}`} aria-label="Music discovery mode">
      <Link className={`${artistStyles.featurePill} ${styles.modePill}`} href="/discover" aria-current={active === "discover" ? "page" : undefined}>Discover</Link>
      <Link className={`${artistStyles.featurePill} ${styles.modePill}`} href="/discover/explore" aria-current={active === "explore" ? "page" : undefined}>Explore</Link>
    </nav>
  );
}
