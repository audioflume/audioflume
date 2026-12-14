"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useHasCurrentSong } from "@/context/PlayerContext";
import SongCard from "@/components/SongCard";
import type { Song } from "@/lib/types";
import styles from "@/components/SimilarSongsOverlay.module.css";

export default function ArtistPreviewPanel({ artistName, songs, onClose }: {
  artistName: string;
  songs: Song[];
  onClose: () => void;
}) {
  const playerVisible = useHasCurrentSong();
  const [playerSpace, setPlayerSpace] = useState(0);
  const [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const player = document.querySelector<HTMLElement>(".filmwave-web-music-player");
    const update = () => setPlayerSpace(playerVisible ? player?.getBoundingClientRect().height ?? 72 : 0);
    update();
    const observer = new ResizeObserver(update);
    if (player) observer.observe(player);
    window.addEventListener("resize", update);
    return () => { observer.disconnect(); window.removeEventListener("resize", update); };
  }, [playerVisible]);

  useEffect(() => {
    const root = document.documentElement;
    const oldOverflow = root.style.overflow;
    const oldGutter = root.style.scrollbarGutter;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const pathname = window.location.pathname;
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    if (window.scrollX !== scrollX || window.scrollY !== scrollY) {
      window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
    }
    return () => {
      root.style.overflow = oldOverflow;
      root.style.scrollbarGutter = oldGutter;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      if (window.location.pathname === pathname && (window.scrollX !== scrollX || window.scrollY !== scrollY)) {
        window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
      }
    };
  }, []);

  function close() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onCloseRef.current();
    else setClosing(true);
  }

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => onCloseRef.current(), 400);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const focused = document.activeElement;
      if (focused && !dialog.current?.contains(focused) && focused.closest('[role="dialog"]')) return;
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
      if (event.key !== "Tab" || !dialog.current) return;
      const controls = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]')).filter(el => el.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && focused === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && focused === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return createPortal(
    <div className={`${styles.backdrop}${closing ? ` ${styles.closing}` : ""}`} style={{ "--similar-player-space": `${playerSpace}px` } as CSSProperties} onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
      <section ref={dialog} role="dialog" aria-modal="true" aria-label={`Preview music by ${artistName}`} className={styles.overlay} onAnimationEnd={event => { if (closing && event.target === event.currentTarget) onCloseRef.current(); }}>
        <header className={styles.header}>
          <div className={styles.supportingText}>Preview music</div>
          <h2>{artistName}</h2>
          <button ref={closeButton} type="button" className="filmwave-modal-close absolute right-5 top-5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border-0 p-0 text-[var(--text-secondary)] transition-colors duration-150" onClick={close} aria-label="Close artist preview">
            <svg width="15" height="15" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="m2.25 2.25 7.5 7.5M9.75 2.25l-7.5 7.5" stroke="currentColor" strokeWidth="0.9" />
            </svg>
          </button>
        </header>
        <div className={styles.results}>
          <div className={styles.resultsHeading}>
            <h3>Featured tracks</h3>
            <span>{songs.length} {songs.length === 1 ? "song" : "songs"}</span>
          </div>
          <div className={`${styles.list} audioflume-discover-music-rows`}>
            <div className="fw-song-list">
              {songs.map(song => <SongCard key={song.id} song={song} playbackQueue={songs} musicLayout showWideMusicMeta showDivider={false} />)}
            </div>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
