"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef } from "react";
import GlobalSearchBar from "@/components/GlobalSearchBar";
import Footer from "@/components/Footer";
import SongCard from "@/components/SongCard";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import { MusicListShell } from "@filmwave/shared";
import { useSongs } from "@/hooks/useSongs";
import Discover2MixedCarousel from "../discover2/Discover2MixedCarousel";
import Discover3ArtistShelves from "../discover3/Discover3ArtistShelves";
import Discover3Playlists from "../discover3/Discover3Playlists";
import styles from "../discover3/Discover3.module.css";
import "../home-page.css";
import "../web-music-song-cards.css";

function FilmLightLeakHeading({ children }: { children: string }) {
  const rowRef = useRef<HTMLSpanElement>(null);
  const arrowRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const arrow = arrowRef.current;
    if (!row || !arrow) return;

    const alignTexture = () => {
      const bounds = row.getBoundingClientRect();
      const arrowBounds = arrow.getBoundingClientRect();
      row.style.setProperty("--film-leak-width", `${bounds.width}px`);
      row.style.setProperty("--film-leak-height", `${bounds.height}px`);
      arrow.style.setProperty("--film-leak-arrow-x", `${arrowBounds.left - bounds.left}px`);
      arrow.style.setProperty("--film-leak-arrow-y", `${arrowBounds.top - bounds.top}px`);
    };

    alignTexture();
    const observer = new ResizeObserver(alignTexture);
    observer.observe(row);
    observer.observe(arrow);
    return () => observer.disconnect();
  }, []);

  return (
    <span ref={rowRef} className={`discover2-watching-heading-hover ${styles.filmLightLeakLabel}`} aria-hidden="true">
      <span className={styles.filmLightLeakText}>{children}</span>
      <span ref={arrowRef} className={`discover2-watching-heading-arrow ${styles.filmLightLeakArrow}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true">
          <path d="M4 21 19 5M4 5h15v15" />
        </svg>
      </span>
    </span>
  );
}

export default function Discover3Page() {
  const { songs, loading } = useSongs();
  const recentSongs = useMemo(() => songs.filter((song) => Boolean(song.audioUrl)).slice(0, 10), [songs]);

  return (
    <main className={styles.page} style={{ "--shelf-side-navigation-background": "transparent", "--shelf-side-navigation-backdrop": "none" } as React.CSSProperties}>
      <GlobalSearchBar position="flow" musicFieldStyle darkSimilarButton />
      <div className={`${styles.stackedSectionRow} ${styles.firstSectionRow} filmwave-section-heading-row`}>
        <h2 className={styles.stackedSectionHeading}>
          <span>Meet the Founding Artists</span>
          <span>Featured artists</span>
        </h2>
        <Link href="/artist2" className="audioflume-arrow-text-link inline-flex items-center gap-[5px] font-light">Explore artists<ArrowUpRightIcon size={18} strokeWidth={1.2} className="translate-y-[2px]" /></Link>
      </div>
      <Discover3ArtistShelves featured sideArrows />
      <h2 className={`${styles.sectionHeading} discover3-heading-scope`}>
        <Link className="discover2-watching-heading-link" href="/artist2" aria-label="Explore artists">
          <span className="discover2-watching-heading-default" aria-hidden="true">Artists we’re watching</span>
          <FilmLightLeakHeading>Explore artists</FilmLightLeakHeading>
        </Link>
      </h2>
      <div className={`${styles.stackedSectionRow} filmwave-section-heading-row`}>
        <h2 className={styles.stackedSectionHeading}>
          <span>Featured this month</span>
          <span>In demand artists &amp; composers</span>
        </h2>
        <Link href="/artist2" className="audioflume-arrow-text-link inline-flex items-center gap-[5px] font-light">Explore artists<ArrowUpRightIcon size={18} strokeWidth={1.2} className="translate-y-[2px]" /></Link>
      </div>
      <Discover3ArtistShelves sideArrows />
      <section className={styles.collection} aria-label="Discover music, artists and playlists">
        <h2>Discover a thoughtfully curated collection of human-made music, crafted to bring stories to life.</h2>
        <div className={`${styles.stackedSectionRow} filmwave-section-heading-row`}>
          <h2 className={styles.stackedSectionHeading}>
            <span>Discover</span>
            <span>Music, artists and playlists</span>
          </h2>
          <Link href="/music" className="audioflume-arrow-text-link inline-flex items-center gap-[5px] font-light">Explore music<ArrowUpRightIcon size={18} strokeWidth={1.2} className="translate-y-[2px]" /></Link>
        </div>
        <Discover2MixedCarousel songs={songs} variant="discover3" sideArrows />
      </section>
      <section className={`${styles.newMusic} audioflume-home-reference-new-songs`} aria-label="Newly added music">
        <h2 className={`${styles.sectionHeading} discover3-heading-scope`}>
        <Link className="discover2-watching-heading-link" href="/music" aria-label="Explore new music">
          <span className="discover2-watching-heading-default" aria-hidden="true">Newly added music</span>
          <FilmLightLeakHeading>Explore new music</FilmLightLeakHeading>
        </Link>
      </h2>
        <div className={`${styles.stackedSectionRow} filmwave-section-heading-row`}>
          <h2 className={styles.stackedSectionHeading}>
            <span>New music added weekly</span>
            <span>Find new music</span>
          </h2>
          <Link href="/music" className="audioflume-arrow-text-link inline-flex items-center gap-[5px] font-light">Explore music library<ArrowUpRightIcon size={18} strokeWidth={1.2} className="translate-y-[2px]" /></Link>
        </div>
        <div className={`${styles.songRows} audioflume-discover-music-rows`}>
          {loading ? <p className={styles.loading} role="status">Loading new music…</p> : (
            <MusicListShell title={null}>
              {recentSongs.map((song, index) => {
                const card = <SongCard key={song.id} song={song} musicLayout showWideMusicMeta showPlaybackStateIcon showDivider={false} />;
                if (index < 8) return card;
                const last = index === recentSongs.length - 1;
                return (
                  <div key={song.id} className={`${styles.fadedSong}${last ? ` ${styles.lastSong}` : ""}`}>
                    {card}
                    {last && <Link href="/music" className={styles.exploreMusic}>Explore more music <ArrowUpRightIcon size={18} strokeWidth={1.5} /></Link>}
                  </div>
                );
              })}
            </MusicListShell>
          )}
        </div>
      </section>
      <h2 className={`${styles.playlistHeading} discover3-heading-scope`}>
        <Link className="discover2-watching-heading-link" href="/curated-playlists" aria-label="Explore curated playlists">
          <span className="discover2-watching-heading-default" aria-hidden="true">Curated playlists made for the edit</span>
          <span className="discover2-watching-heading-hover" aria-hidden="true">
            Explore curated playlists
            <svg className="discover2-watching-heading-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true">
              <path d="M4 21 19 5M4 5h15v15" />
            </svg>
          </span>
        </Link>
      </h2>
      <div className={`${styles.stackedSectionRow} filmwave-section-heading-row`}>
        <h2 className={styles.stackedSectionHeading}>
          <span>Curated playlists</span>
          <span>Made for the edit</span>
        </h2>
        <Link href="/curated-playlists" className="audioflume-arrow-text-link inline-flex items-center gap-[5px] font-light">Explore playlists<ArrowUpRightIcon size={18} strokeWidth={1.2} className="translate-y-[2px]" /></Link>
      </div>
      <Discover3Playlists showHeading={false} />
      <section className={styles.cta} aria-label="Explore membership">
        <h2 className="discover3-heading-scope">
          <Link className="discover2-watching-heading-link" href="/pricing" aria-label="Explore membership">
            <span className="discover2-watching-heading-default" aria-hidden="true">Find the right sound for your next story.</span>
            <span className="discover2-watching-heading-hover" aria-hidden="true">
              Explore membership
              <svg className="discover2-watching-heading-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true">
                <path d="M4 21 19 5M4 5h15v15" />
              </svg>
            </span>
          </Link>
        </h2>
      </section>
      <div className={styles.footer}>
        <Footer pageGutter={false} showTopBorder={false} />
      </div>
    </main>
  );
}
