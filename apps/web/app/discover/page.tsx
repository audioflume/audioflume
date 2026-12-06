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
  const textRef = useRef<HTMLSpanElement>(null);
  const arrowRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const text = textRef.current;
    const arrow = arrowRef.current;
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const link = row?.closest("a");
    const ctx = canvas?.getContext("2d");
    if (!row || !text || !arrow || !canvas || !video || !link || !ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = false;
    let frame = 0;
    let mask: HTMLCanvasElement | null = null;
    let disposed = false;

    const rebuildMask = () => {
      const bounds = row.getBoundingClientRect();
      const textBounds = text.getBoundingClientRect();
      const arrowBounds = arrow.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(bounds.width * ratio);
      canvas.height = Math.ceil(bounds.height * ratio);
      const next = document.createElement("canvas");
      next.width = canvas.width;
      next.height = canvas.height;
      const maskContext = next.getContext("2d");
      if (!maskContext) return;
      const computed = getComputedStyle(text);
      maskContext.scale(ratio, ratio);
      maskContext.fillStyle = "#fff";
      maskContext.font = `${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;
      maskContext.textBaseline = "alphabetic";
      maskContext.letterSpacing = computed.letterSpacing === "normal" ? "0px" : computed.letterSpacing;
      // A DOM baseline probe keeps the canvas aligned to the original typography.
      const probe = document.createElement("span");
      probe.style.cssText = "display:inline-block;width:0;height:0;padding:0;margin:0;vertical-align:baseline";
      text.appendChild(probe);
      const baseline = probe.getBoundingClientRect().top - bounds.top;
      probe.remove();
      maskContext.fillText(children, textBounds.left - bounds.left, baseline);
      maskContext.save();
      maskContext.translate(arrowBounds.left - bounds.left, arrowBounds.top - bounds.top);
      maskContext.scale(arrowBounds.width / 24, arrowBounds.height / 24);
      maskContext.strokeStyle = "#fff";
      maskContext.lineWidth = 2.7;
      maskContext.lineCap = "butt";
      maskContext.lineJoin = "miter";
      maskContext.stroke(new Path2D("M4 21 19 5M4 5h15v15"));
      maskContext.restore();
      mask = next;
      draw();
    };

    const draw = () => {
      if (!mask || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      const width = canvas.width;
      const height = canvas.height;
      const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(video, (width - w) / 2, (height - h) / 2, w, h);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      row.dataset.videoReady = "true";
    };

    const tick = () => {
      if (!active || reducedMotion.matches) return;
      draw();
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      const next = link.matches(":hover, :focus-visible");
      if (next === active) return;
      active = next;
      cancelAnimationFrame(frame);
      if (active) {
        if (reducedMotion.matches) {
          draw();
        } else {
          void video.play().catch(() => {});
          tick();
        }
      } else {
        video.pause();
      }
    };

    const onMotionChange = () => {
      cancelAnimationFrame(frame);
      if (reducedMotion.matches) {
        video.pause();
        draw();
      } else if (active) {
        void video.play().catch(() => {});
        tick();
      }
    };

    const observer = new ResizeObserver(rebuildMask);
    observer.observe(row);
    observer.observe(text);
    observer.observe(arrow);
    video.addEventListener("loadeddata", draw);
    link.addEventListener("pointerenter", sync);
    link.addEventListener("pointerleave", sync);
    link.addEventListener("focus", sync);
    link.addEventListener("blur", sync);
    reducedMotion.addEventListener("change", onMotionChange);
    rebuildMask();
    void document.fonts.ready.then(() => { if (!disposed) rebuildMask(); });
    sync();

    return () => {
      disposed = true;
      active = false;
      cancelAnimationFrame(frame);
      video.pause();
      observer.disconnect();
      video.removeEventListener("loadeddata", draw);
      link.removeEventListener("pointerenter", sync);
      link.removeEventListener("pointerleave", sync);
      link.removeEventListener("focus", sync);
      link.removeEventListener("blur", sync);
      reducedMotion.removeEventListener("change", onMotionChange);
    };
  }, [children]);

  return (
    <span ref={rowRef} className={`discover2-watching-heading-hover ${styles.filmLightLeakLabel}`} aria-hidden="true">
      <span ref={textRef} className={styles.filmLightLeakText}>{children}</span>
      <svg ref={arrowRef} className="discover2-watching-heading-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true">
        <path d="M4 21 19 5M4 5h15v15" />
      </svg>
      <video ref={videoRef} className={styles.filmLightLeakVideo} src="https://pub-cd585d75522a44bb9dad78b6f9974d03.r2.dev/15797673_1920_1080_25fps.mp4" muted loop playsInline preload="auto" />
      <canvas ref={canvasRef} className={styles.filmLightLeakCanvas} />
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
