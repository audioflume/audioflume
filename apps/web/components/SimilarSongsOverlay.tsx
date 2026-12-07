"use client";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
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

function SimilarSongsSession({ history, activeIndex, onSelect, onClose }: {
  history: Song[];
  activeIndex: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const reference = history[activeIndex];
  const { songs, loading, error } = useSongs();
  const playerVisible = useHasCurrentSong();
  const { setQueue } = usePlayer();
  const results = useMemo(() => songs
    .filter(song => song.id !== reference.id && Boolean(song.audioUrl))
    .map(song => ({ song, score: similarity(reference, song) }))
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.song.id.localeCompare(b.song.id))
    .map(result => result.song), [songs, reference]);
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const activeHistory = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [playerSpace, setPlayerSpace] = useState(0);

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
    scrollArea.current?.scrollTo({ top: 0 });
    activeHistory.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeIndex, history.length]);

  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    const oldHtmlOverflow = document.documentElement.style.overflow;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = oldOverflow;
      document.documentElement.style.overflow = oldHtmlOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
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
  }, [onClose]);

  return createPortal(
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.overlay} style={{ "--similar-player-space": `${playerSpace}px` } as CSSProperties}>
      <header className={styles.header}>
        <div className={styles.headingRow}>
          <h2 id={titleId}>Find similar</h2>
          <button ref={closeButton} type="button" className={styles.close} onClick={onClose} aria-label="Close similar songs">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" stroke="currentColor" strokeWidth="1.5" /></svg>
          </button>
        </div>
        <nav className={styles.history} aria-label="Reference song history">
          {history.map((song, index) => (
            <Fragment key={`${song.id}:${index}`}>
              {index > 0 && <span className={styles.connector} aria-hidden="true" />}
              <button ref={index === activeIndex ? activeHistory : undefined} type="button" className={styles.historyItem} aria-current={index === activeIndex ? "true" : undefined} aria-label={`Reference: ${song.title} by ${song.artist}`} onClick={() => onSelect(index)}>
                {song.coverArt ? <img src={song.coverArt} alt="" className={styles.historyArt} /> : <span className={styles.historyArt} />}
                <span className={styles.historyCopy}><strong>{song.title}</strong><small>{song.artist}</small></span>
              </button>
            </Fragment>
          ))}
        </nav>
      </header>
      <div ref={scrollArea} className={styles.results}>
        <div className={styles.resultsHeading}>
          <h3>Similar songs</h3>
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
    </section>,
    document.body,
  );
}

export default function SimilarSongsOverlay() {
  const pathname = usePathname();
  const [session, setSession] = useState<{ pathname: string; history: Song[]; activeIndex: number } | null>(null);
  useEffect(() => {
    function open(event: Event) {
      const song = (event as CustomEvent<Song>).detail;
      if (!song?.id) return;
      setSession(current => {
        if (!current || current.pathname !== pathname) return { pathname, history: [song], activeIndex: 0 };
        if (current.history[current.activeIndex].id === song.id) return current;
        const history = [...current.history.slice(0, current.activeIndex + 1), song];
        return { pathname, history, activeIndex: history.length - 1 };
      });
    }
    window.addEventListener("audioflume:find-similar-song", open);
    return () => window.removeEventListener("audioflume:find-similar-song", open);
  }, [pathname]);

  useEffect(() => { setSession(null); }, [pathname]);
  if (!session || session.pathname !== pathname) return null;
  return <SimilarSongsSession history={session.history} activeIndex={session.activeIndex} onSelect={index => setSession(current => current ? { ...current, activeIndex: index } : current)} onClose={() => setSession(null)} />;
}
