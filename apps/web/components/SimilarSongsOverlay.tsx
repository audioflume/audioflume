"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useHasCurrentSong, usePlayer } from "@/context/PlayerContext";
import { useSongs } from "@/hooks/useSongs";
import type { Song } from "@/lib/types";
import { similarity } from "@/app/discover/explore/spatialLayout";
import SongCard from "@/components/SongCard";
import LoadingSpinner from "@/components/LoadingSpinner";
import styles from "./SimilarSongsOverlay.module.css";
import "@/app/web-music-song-cards.css";

// Require meaningful genre agreement before considering other similarity signals.
function hasCompatibleGenres(reference: Song, candidate: Song) {
  const normalize = (values: string[] | undefined) =>
    new Set((values ?? []).map(value => value.trim().toLowerCase()).filter(Boolean));
  const referenceGenres = normalize(reference.genres);
  const candidateGenres = normalize(candidate.genres);
  if (!referenceGenres.size || !candidateGenres.size) return false;
  const shared = [...referenceGenres].filter(genre => candidateGenres.has(genre)).length;
  return shared / Math.max(referenceGenres.size, candidateGenres.size) >= .5;
}

function SimilarSongsSession({ reference, anchor, closing, onClose, onExited }: {
  reference: Song;
  anchor: HTMLElement | null;
  closing: boolean;
  onClose: () => void;
  onExited: () => void;
}) {
  const { songs, loading, error } = useSongs();
  const playerVisible = useHasCurrentSong();
  const { setQueue } = usePlayer();
  const results = useMemo(() => songs
    .filter(song => song.id !== reference.id && Boolean(song.audioUrl) && hasCompatibleGenres(reference, song))
    .map(song => ({ song, score: similarity(reference, song) }))
    .filter(result => result.score >= .3)
    .sort((a, b) => b.score - a.score || a.song.id.localeCompare(b.song.id))
    .map(result => result.song), [songs, reference]);
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [playerSpace, setPlayerSpace] = useState(0);
  const [scrolledPastThreshold, setScrolledPastThreshold] = useState(false);

  useEffect(() => {
    if (anchor) return;
    const player = document.querySelector<HTMLElement>(".filmwave-web-music-player");
    const update = () => setPlayerSpace(playerVisible ? player?.getBoundingClientRect().height ?? 72 : 0);
    update();
    const observer = new ResizeObserver(update);
    if (player) observer.observe(player);
    window.addEventListener("resize", update);
    return () => { observer.disconnect(); window.removeEventListener("resize", update); };
  }, [playerVisible, anchor]);

  useEffect(() => {
    scrollArea.current?.scrollTo({ top: 0 });
    setScrolledPastThreshold(false);
  }, [reference.id]);

  useEffect(() => {
    if (anchor) return;
    const root = document.documentElement;
    const oldHtmlOverflow = root.style.overflow;
    const oldScrollbarGutter = root.style.scrollbarGutter;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const pathname = window.location.pathname;

    // Keep the body's existing overflow-x: clip and sticky positioning intact.
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    if (window.scrollX !== scrollX || window.scrollY !== scrollY) {
      window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
    }

    return () => {
      root.style.overflow = oldHtmlOverflow;
      root.style.scrollbarGutter = oldScrollbarGutter;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      if (window.location.pathname === pathname && (window.scrollX !== scrollX || window.scrollY !== scrollY)) {
        window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
      }
    };
  }, [anchor]);

  useEffect(() => {
    if (anchor) return;
    function onKey(event: KeyboardEvent) {
      // Let a nested licensing, playlist or authentication modal handle its own keys.
      const focused = document.activeElement;
      if (focused && !dialog.current?.contains(focused) && focused.closest('[role="dialog"]')) return;
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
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
  }, [onClose, anchor]);

  const resultContent = (
      <div ref={scrollArea} className={anchor ? styles.inlineResults : styles.results} onScroll={anchor ? undefined : event => setScrolledPastThreshold(event.currentTarget.scrollTop > 18)}>
        <div className={styles.resultsHeading}>
          {anchor && <button type="button" className={styles.inlineClose} onClick={onClose} aria-label="Close similar songs"><svg width="15" height="15" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.25 2.25 7.5 7.5M9.75 2.25l-7.5 7.5" stroke="currentColor" strokeWidth="0.9" /></svg></button>}
          <h3>{anchor && anchor.dataset.similarSongAnchor !== reference.id ? `Similar to ${reference.title}` : "Similar songs"}</h3>
          {!loading && !error && <span>{results.length} {results.length === 1 ? "match" : "matches"}</span>}
        </div>
        {loading ? <div className={styles.status}><LoadingSpinner size={28} stroke={7} /></div> : error && !songs.length ? (
          <div className={styles.status} role="alert">Unable to load similar songs. Close and try again.</div>
        ) : results.length === 0 ? <div className={styles.status}>No matching tracks found.</div> : (
          <div className={`${styles.list} audioflume-discover-music-rows`} onClickCapture={event => {
            const target = event.target;
            if (target instanceof Element && target.closest(".filmwave-song-cover, .filmwave-song-title, .filmwave-song-wave-wrap")) setQueue(results);
          }}>
            <div className="fw-song-list">
              {results.map(song => <SongCard key={song.id} song={song} musicLayout showWideMusicMeta showDivider={false} />)}
            </div>
          </div>
        )}
      </div>
  );

  if (anchor) return createPortal(
    <section className={`${styles.inlinePanel}${closing ? ` ${styles.inlineClosing}` : ""}`} data-similar-inline-panel aria-label="Similar songs" onAnimationEnd={event => { if (closing && event.target === event.currentTarget) onExited(); }}>
      <div className={styles.inlineContent}>{resultContent}</div>
    </section>, anchor,
  );

  return createPortal(
    <div className={`${styles.backdrop}${closing ? ` ${styles.closing}` : ""}`} style={{ "--similar-player-space": `${playerSpace}px` } as CSSProperties} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.overlay} onAnimationEnd={event => { if (closing && event.target === event.currentTarget) onExited(); }}>
      <header className={`${styles.header}${scrolledPastThreshold ? ` ${styles.headerScrolled}` : ""}`}>
        <h2 id={titleId}>Find similar</h2>
        <div className={styles.supportingText}><svg width={18} height={18} viewBox="59.9 2.59 21.97 20.34" fill="currentColor" aria-hidden="true">
                      <path d="M71.49,2.59h1.93v10.17h-1.93V2.59Z"/>
                      <path d="M68.36,12.76h1.93v10.17h-1.93v-10.17Z"/>
                      <path d="M65.22,6.61h1.93v6.15h-1.93v-6.15Z"/>
                      <path d="M74.62,12.77h1.93v6.15h-1.93v-6.15Z"/>
                      <path d="M77.75,9.37h1.93v3.39h-1.93v-3.39Z"/>
                      <path d="M62.09,12.77h1.93v3.39h-1.93v-3.39Z"/>
                    </svg>
          <span>Discover music with a similar sound</span>
        </div>
        <button ref={closeButton} type="button" className="filmwave-modal-close absolute right-5 top-5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border-0 p-0 text-[var(--text-secondary)] transition-colors duration-150" onClick={onClose} aria-label="Close similar songs">
          <svg width="15" height="15" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="m2.25 2.25 7.5 7.5M9.75 2.25l-7.5 7.5" stroke="currentColor" strokeWidth="0.9" />
          </svg>
        </button>
        <div className={`${styles.reference} audioflume-discover-music-rows`}>
          <div className="fw-song-list" onClickCapture={event => {
            const target = event.target;
            if (target instanceof Element && target.closest(".filmwave-song-cover, .filmwave-song-title, .filmwave-song-wave-wrap")) setQueue([reference, ...results]);
          }}>
            <SongCard song={reference} musicLayout showWideMusicMeta showDivider={false} />
          </div>
        </div>
      </header>
      {resultContent}
    </section>
    </div>,
    document.body,
  );
}

export default function SimilarSongsOverlay() {
  const pathname = usePathname();
  const [session, setSession] = useState<{ pathname: string; reference: Song; anchor: HTMLElement | null } | null>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    function open(event: Event) {
      const detail = (event as CustomEvent<Song | { song: Song; anchor: HTMLElement | null }>).detail;
      const song = detail && "song" in detail ? detail.song : detail;
      if (!song?.id) return;
      const explicitAnchor = detail && "song" in detail ? detail.anchor : null;
      // Clicking a result changes the reference within its existing expansion.
      const outerAnchor = explicitAnchor?.closest("[data-similar-inline-panel]")?.parentElement;
      const anchor = outerAnchor ?? explicitAnchor ?? Array.from(document.querySelectorAll<HTMLElement>("[data-similar-song-anchor]")).find(el => el.dataset.similarSongAnchor === song.id && !el.closest('[data-similar-inline-panel], [role="dialog"]') && el.previousElementSibling?.getClientRects().length) ?? null;
      if (anchor && !anchor.isConnected) return;
      if (session?.anchor === anchor && anchor && session.reference.id === song.id && !closing) {
        close();
        return;
      }
      setClosing(false);
      setSession({ pathname, reference: song, anchor });
      if (anchor && !explicitAnchor) anchor.previousElementSibling?.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
    window.addEventListener("audioflume:find-similar-song", open);
    return () => window.removeEventListener("audioflume:find-similar-song", open);
  }, [pathname, session, closing]);

  useEffect(() => { setSession(null); setClosing(false); }, [pathname]);

  useEffect(() => {
    if (!session?.anchor) return;
    const anchor = session.anchor;
    const observer = new MutationObserver(() => {
      if (!anchor.isConnected) { setSession(null); setClosing(false); }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [session]);

  useEffect(() => {
    if (!closing) return;
    // Fallback if an animation-end event is interrupted or unavailable.
    const timer = window.setTimeout(() => { setSession(null); setClosing(false); }, 300);
    return () => window.clearTimeout(timer);
  }, [closing]);

  function close() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSession(null);
      setClosing(false);
    } else {
      setClosing(true);
    }
  }

  if (!session || session.pathname !== pathname) return null;
  return <SimilarSongsSession reference={session.reference} anchor={session.anchor} closing={closing} onClose={close} onExited={() => { setSession(null); setClosing(false); }} />;
}
