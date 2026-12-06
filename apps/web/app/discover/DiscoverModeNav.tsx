import Link from "next/link";
import styles from "./Explore.module.css";

export default function DiscoverModeNav({ active }: { active: "discover" | "explore" }) {
  return (
    <nav className={styles.modeNav} aria-label="Music discovery mode">
      <Link href="/discover" aria-current={active === "discover" ? "page" : undefined}>Discover</Link>
      <Link href="/discover/explore" aria-current={active === "explore" ? "page" : undefined}>Explore</Link>
    </nav>
  );
}
