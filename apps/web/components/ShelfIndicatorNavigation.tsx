"use client";

import { useEffect, useState, type PointerEvent, type RefObject } from "react";
import styles from "./ShelfIndicatorNavigation.module.css";

type Props = {
  label: string;
  scrollerRef: RefObject<HTMLDivElement | null>;
  itemCount: number;
  onPrev: () => void;
  onNext: () => void;
  disabled?: boolean;
  className?: string;
  progressScrollbar?: boolean;
  sideArrows?: boolean;
  centerY?: number;
  loopItemCount?: number;
  onProgressPointerDown?: () => void;
  onProgressPointerUp?: () => void;
};

export default function ShelfIndicatorNavigation({
  label,
  scrollerRef,
  itemCount,
  onPrev,
  onNext,
  disabled = false,
  className = "",
  progressScrollbar = true,
  sideArrows = true,
  centerY,
  loopItemCount,
  onProgressPointerDown,
  onProgressPointerUp,
}: Props) {
  const [position, setPosition] = useState({
    canPrev: false,
    canNext: false,
    current: 0,
    ratio: 0,
  });

  function getLoopWidth(scroller: HTMLDivElement) {
    if (!loopItemCount) return 0;
    const first = scroller.children[0];
    const repeat = scroller.children[loopItemCount];
    const width = first && repeat ? repeat.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
    return width > scroller.clientWidth ? width : 0;
  }

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const update = () => {
      const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      const loopWidth = getLoopWidth(scroller);
      if (loopWidth > 0) {
        const center = scroller.scrollLeft + scroller.clientWidth / 2;
        const ratio = ((center % loopWidth + loopWidth) % loopWidth) / loopWidth;
        setPosition({ canPrev: true, canNext: true, current: Math.round(ratio * 3), ratio });
        return;
      }
      const current = maxScroll > 0
        ? Math.round((scroller.scrollLeft / maxScroll) * 3)
        : 0;
      setPosition({
        canPrev: scroller.scrollLeft > 4,
        canNext: scroller.scrollLeft < maxScroll - 4,
        current,
        ratio: maxScroll > 0 ? scroller.scrollLeft / maxScroll : 0,
      });
    };

    update();
    scroller.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(scroller);

    return () => {
      scroller.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [scrollerRef, itemCount, loopItemCount]);

  function dragProgress(event: PointerEvent<HTMLDivElement>) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const track = event.currentTarget;
    const thumb = track.firstElementChild as HTMLElement | null;
    if (!thumb) return;
    const bounds = track.getBoundingClientRect();
    const travel = Math.max(0, bounds.width - thumb.getBoundingClientRect().width);
    const position = Math.max(0, Math.min(travel, event.clientX - bounds.left - thumb.getBoundingClientRect().width / 2));
    const loopWidth = getLoopWidth(scroller);
    if (loopWidth > 0) {
      const ratio = travel > 0 ? position / travel : 0;
      scroller.scrollLeft = loopWidth + Math.min(loopWidth - 1, ratio * loopWidth) - scroller.clientWidth / 2;
      return;
    }
    scroller.scrollLeft = travel > 0
      ? (position / travel) * Math.max(0, scroller.scrollWidth - scroller.clientWidth)
      : 0;
  }

  function handleProgressPointerDown(event: PointerEvent<HTMLDivElement>) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    onProgressPointerDown?.();
    scroller.style.scrollSnapType = "none";
    scroller.style.scrollBehavior = "auto";
    dragProgress(event);
  }

  function handleProgressPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) dragProgress(event);
  }

  function handleProgressPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    onProgressPointerUp?.();
    const scroller = scrollerRef.current;
    if (scroller) {
      scroller.style.scrollSnapType = "";
      scroller.style.scrollBehavior = "";
    }
  }

  if (sideArrows) {
    return (
      <div className={styles.sideNavigation} aria-label={`${label} navigation`} style={centerY === undefined ? undefined : { top: 0, bottom: "auto", height: centerY * 2 }}>
        <button type="button" onClick={onPrev} disabled={disabled || !position.canPrev} aria-label={`Previous ${label}`}>
          <svg width="8" height="12" viewBox="8 5 8 14" fill="none" aria-hidden="true">
            <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="butt" strokeLinejoin="miter" />
          </svg>
        </button>
        <button type="button" onClick={onNext} disabled={disabled || !position.canNext} aria-label={`Next ${label}`}>
          <svg width="8" height="12" viewBox="8 5 8 14" fill="none" aria-hidden="true">
            <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="butt" strokeLinejoin="miter" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className={`audioflume-discover-artist-navigation ${styles.navigation} ${className}`} aria-label={`${label} navigation`}>
      {progressScrollbar ? (
        <div
          className={styles.scrollbarTrack}
          role="scrollbar"
          aria-label={`Scroll ${label}`}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(position.ratio * 100)}
          tabIndex={0}
          onPointerDown={handleProgressPointerDown}
          onPointerMove={handleProgressPointerMove}
          onPointerUp={handleProgressPointerUp}
          onPointerCancel={handleProgressPointerUp}
          onKeyDown={(event) => {
            const scroller = scrollerRef.current;
            if (!scroller || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
            const loopWidth = getLoopWidth(scroller);
            if (loopWidth > 0) {
              if (event.key === "Home" || event.key === "End") {
                scroller.scrollTo({ left: loopWidth + (event.key === "End" ? loopWidth - 1 : 0) - scroller.clientWidth / 2 });
              } else if (event.key === "ArrowRight") onNext();
              else onPrev();
              return;
            }
            if (event.key === "Home") scroller.scrollTo({ left: 0 });
            else if (event.key === "End") scroller.scrollTo({ left: maxScroll });
            else scroller.scrollBy({ left: (event.key === "ArrowRight" ? 1 : -1) * Math.max(60, scroller.clientWidth / 3) });
          }}
        >
          <span className={styles.scrollbarThumb} style={{ left: `${position.ratio * 100}%`, transform: `translateX(-${position.ratio * 100}%)` }} />
        </div>
      ) : (
        <div className={`audioflume-discover-artist-navigation-progress ${styles.progress}`} aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <span key={index} className={index === position.current ? `is-active ${styles.active}` : ""} />
          ))}
        </div>
      )}
      <div className={`audioflume-discover-artist-navigation-arrows ${styles.arrows}`}>
        <button type="button" onClick={onPrev} disabled={disabled || !position.canPrev} aria-label={`Previous ${label}`}>
          <svg width="6" height="11" viewBox="8 5 8 14" fill="none" aria-hidden="true">
            <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" onClick={onNext} disabled={disabled || !position.canNext} aria-label={`Next ${label}`}>
          <svg width="6" height="11" viewBox="8 5 8 14" fill="none" aria-hidden="true">
            <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
