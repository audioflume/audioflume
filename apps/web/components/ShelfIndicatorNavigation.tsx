"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import styles from "./ShelfIndicatorNavigation.module.css";

// Cache small artwork samples by URL across shelves, including repeated carousel cards.
const SAMPLE_SIZE = 64;
const artworkSamples = new Map<string, Promise<ImageData | null>>();
const MAX_ARTWORK_SAMPLES = 96;

function readArtwork(image: HTMLImageElement): ImageData | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SAMPLE_SIZE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    return context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  } catch {
    return null;
  }
}

function getArtworkSample(image: HTMLImageElement) {
  const url = image.currentSrc || image.src;
  if (!url || !image.complete || !image.naturalWidth) return null;
  const cached = artworkSamples.get(url);
  if (cached) return cached;
  const direct = readArtwork(image);
  const sample = direct ? Promise.resolve(direct) : new Promise<ImageData | null>((resolve) => {
    // The displayed image may have been loaded without CORS. Request only its
    // existing URL anonymously; hosts that disallow pixel access use the fallback.
    const copy = new Image();
    copy.crossOrigin = "anonymous";
    copy.decoding = "async";
    copy.onload = () => resolve(readArtwork(copy));
    copy.onerror = () => resolve(null);
    copy.src = url;
  });
  if (artworkSamples.size >= MAX_ARTWORK_SAMPLES) {
    const oldest = artworkSamples.keys().next().value;
    if (oldest !== undefined) artworkSamples.delete(oldest);
  }
  artworkSamples.set(url, sample);
  return sample;
}

function positionOffset(value: string, freeSpace: number) {
  if (value.endsWith("%")) return freeSpace * (parseFloat(value) / 100);
  if (value.endsWith("px")) return parseFloat(value);
  if (value === "left" || value === "top") return 0;
  if (value === "right" || value === "bottom") return freeSpace;
  return freeSpace / 2;
}

function sampleColor(image: HTMLImageElement, pixels: ImageData, region: DOMRect) {
  const rect = image.getBoundingClientRect();
  const { objectFit, objectPosition } = getComputedStyle(image);
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;
  if (!rect.width || !rect.height || !naturalWidth || !naturalHeight) return null;
  const contain = Math.min(rect.width / naturalWidth, rect.height / naturalHeight);
  const scale = objectFit === "cover" ? Math.max(rect.width / naturalWidth, rect.height / naturalHeight)
    : objectFit === "contain" ? contain
    : objectFit === "scale-down" ? Math.min(1, contain) : 1;
  const width = objectFit === "fill" ? rect.width : naturalWidth * scale;
  const height = objectFit === "fill" ? rect.height : naturalHeight * scale;
  const [positionX = "50%", positionY = "50%"] = objectPosition.split(/\s+/);
  const left = rect.left + positionOffset(positionX, rect.width - width);
  const top = rect.top + positionOffset(positionY, rect.height - height);
  // Include the area immediately around the pill, not just the center pixel.
  const x0 = Math.max(0, Math.floor((Math.max(rect.left, region.left - 24) - left) / width * SAMPLE_SIZE));
  const x1 = Math.min(SAMPLE_SIZE, Math.ceil((Math.min(rect.right, region.right + 24) - left) / width * SAMPLE_SIZE));
  const y0 = Math.max(0, Math.floor((Math.max(rect.top, region.top - 24) - top) / height * SAMPLE_SIZE));
  const y1 = Math.min(SAMPLE_SIZE, Math.ceil((Math.min(rect.bottom, region.bottom + 24) - top) / height * SAMPLE_SIZE));
  let total = 0;
  let count = 0;
  // Group nearby chromatic pixels by hue so complementary colours do not
  // average into grey. Prefer vivid pixels and keep their original hue.
  const hues = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, saturation: 0 }));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const index = (y * SAMPLE_SIZE + x) * 4;
      if (pixels.data[index + 3] < 128) continue;
      const r = pixels.data[index] / 255;
      const g = pixels.data[index + 1] / 255;
      const b = pixels.data[index + 2] / 255;
      total += 255 * (.2126 * r + .7152 * g + .0722 * b);
      count++;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const chroma = max - min;
      if (chroma < .035 || max < .06) continue;
      const saturation = chroma / max;
      const rawHue = max === r ? (g - b) / chroma
        : max === g ? 2 + (b - r) / chroma
        : 4 + (r - g) / chroma;
      const hue = (rawHue * 60 + 360) % 360;
      const weight = chroma * saturation;
      const group = hues[Math.round(hue / 15) % 24];
      const angle = hue * Math.PI / 180;
      group.weight += weight;
      group.x += Math.cos(angle) * weight;
      group.y += Math.sin(angle) * weight;
      group.saturation += saturation * weight;
    }
  }
  if (!count) return null;
  const dominant = hues.reduce((best, group) => group.weight > best.weight ? group : best);
  // A genuinely neutral image should stay neutral, not acquire a random hue.
  if (dominant.weight / count < .006) return { brightness: total / count, hue: null, saturation: 0 };
  return {
    brightness: total / count,
    hue: (Math.atan2(dominant.y, dominant.x) * 180 / Math.PI + 360) % 360,
    saturation: dominant.saturation / dominant.weight,
  };
}

function findArtwork(scroller: HTMLDivElement, region: DOMRect) {
  let best: HTMLImageElement | null = null;
  let bestScore = 0;
  const viewport = scroller.getBoundingClientRect();
  for (const image of Array.from(scroller.querySelectorAll("img"))) {
    const rect = image.getBoundingClientRect();
    if (rect.width < 64 || rect.height < 64 || !image.complete || !image.naturalWidth) continue;
    const overlapWidth = Math.max(0, Math.min(rect.right, viewport.right, region.right + 24) - Math.max(rect.left, viewport.left, region.left - 24));
    const overlapHeight = Math.max(0, Math.min(rect.bottom, viewport.bottom, region.bottom + 24) - Math.max(rect.top, viewport.top, region.top - 24));
    const score = overlapWidth * overlapHeight;
    if (score > bestScore) {
      best = image;
      bestScore = score;
    }
  }
  return best;
}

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
  fullWidthScrollbar?: boolean;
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
  fullWidthScrollbar = false,
  centerY,
  loopItemCount,
  onProgressPointerDown,
  onProgressPointerUp,
}: Props) {
  const sideNavigationRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (!sideArrows) return;
    const scroller = scrollerRef.current;
    const navigation = sideNavigationRef.current;
    const shelf = navigation?.parentElement;
    if (!scroller || !navigation || !shelf) return;
    const buttons = Array.from(navigation.querySelectorAll("button"));
    const hoverCapable = window.matchMedia("(hover: hover)");
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let revision = 0;

    function applyTint(button: HTMLButtonElement, color: ReturnType<typeof sampleColor>) {
      if (color === null) {
        button.style.removeProperty("--shelf-pill-tint");
        button.style.removeProperty("--shelf-pill-opacity");
        button.style.removeProperty("--shelf-pill-hover-opacity");
        return;
      }
      const blend = Math.max(0, Math.min(1, (color.brightness - 65) / 105));
      if (color.hue === null) {
        const shade = Math.round(165 - 145 * blend);
        button.style.setProperty("--shelf-pill-tint", `rgb(${shade} ${shade} ${shade})`);
      } else {
        // Brighten dark colours without diluting their hue into a grey tint.
        const saturation = Math.round(Math.min(1, Math.max(.92, color.saturation * 1.65)) * 100);
        const lightness = Math.round(53 - 18 * blend);
        button.style.setProperty("--shelf-pill-tint", `hsl(${Math.round(color.hue)} ${saturation}% ${lightness}%)`);
      }
      const alpha = .60 + .10 * blend;
      button.style.setProperty("--shelf-pill-opacity", alpha.toFixed(3));
      button.style.setProperty("--shelf-pill-hover-opacity", Math.min(.86, alpha + .12).toFixed(3));
    }

    function sample() {
      timer = undefined;
      if (!active || (hoverCapable.matches && !shelf!.matches(":hover, :focus-within"))) return;
      const currentRevision = ++revision;
      for (const button of buttons) {
        if (button.disabled) continue;
        const region = button.getBoundingClientRect();
        const image = findArtwork(scroller!, region);
        const pixels = image && getArtworkSample(image);
        if (!image || !pixels) {
          applyTint(button, null);
          continue;
        }
        void pixels.then((data) => {
          if (!active || currentRevision !== revision) return;
          const currentRegion = button.getBoundingClientRect();
          // Ignore an asynchronous result if another card has moved underneath.
          if (findArtwork(scroller!, currentRegion) !== image) {
            schedule();
            return;
          }
          applyTint(button, data ? sampleColor(image, data, currentRegion) : null);
        });
      }
    }

    function schedule() {
      if (!active || timer !== undefined) return;
      timer = setTimeout(sample, 100);
    }

    shelf.addEventListener("pointerenter", schedule);
    shelf.addEventListener("focusin", schedule);
    scroller.addEventListener("scroll", schedule, { passive: true });
    scroller.addEventListener("load", schedule, true);
    window.addEventListener("resize", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(scroller);
    schedule();
    return () => {
      active = false;
      clearTimeout(timer);
      observer.disconnect();
      shelf.removeEventListener("pointerenter", schedule);
      shelf.removeEventListener("focusin", schedule);
      scroller.removeEventListener("scroll", schedule);
      scroller.removeEventListener("load", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [sideArrows, scrollerRef, itemCount, centerY, position.canPrev, position.canNext]);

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
      <div ref={sideNavigationRef} className={styles.sideNavigation} aria-label={`${label} navigation`} style={centerY === undefined ? undefined : { top: 0, bottom: "auto", height: centerY * 2 }}>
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
    <div className={`audioflume-discover-artist-navigation ${styles.navigation} ${fullWidthScrollbar ? styles.fullWidthScrollbar : ""} ${className}`} aria-label={`${label} navigation`}>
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
      {!fullWidthScrollbar && <div className={`audioflume-discover-artist-navigation-arrows ${styles.arrows}`}>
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
      </div>}
    </div>
  );
}
