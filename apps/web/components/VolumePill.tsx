"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SongActionButton } from "@filmwave/shared";
import VolumeIcon from "@/components/icons/VolumeIcon";
import styles from "./VolumePill.module.css";

type Props = {
  volume: number;
  onChange: (volume: number, previewOnly?: boolean) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const VOLUME_PREVIEW_INTERVAL_MS = 50;

function clampVolume(value: number) {
  return Math.max(0, Math.min(1, value));
}

export default function VolumePill({ volume, onChange, open, onOpenChange }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const currentVolume = useRef(volume);
  const [displayVolume, setDisplayVolume] = useState(volume);
  const drag = useRef<number | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPreviewAt = useRef(-Infinity);

  const previewVolume = useCallback(() => {
    if (process.env.NEXT_PUBLIC_AUDIOFLUME_SMOOTH_VOLUME === "1") {
      onChange(currentVolume.current, true);
      return;
    }
    // Keep the UI immediate, but coalesce native audio volume updates.
    const flush = () => {
      previewTimer.current = null;
      lastPreviewAt.current = performance.now();
      onChange(currentVolume.current, true);
    };
    if (previewTimer.current !== null) return;
    const remaining = VOLUME_PREVIEW_INTERVAL_MS - (performance.now() - lastPreviewAt.current);
    if (remaining <= 0) flush();
    else previewTimer.current = setTimeout(flush, remaining);
  }, [onChange]);

  const commitVolume = useCallback(() => {
    if (previewTimer.current !== null) clearTimeout(previewTimer.current);
    previewTimer.current = null;
    lastPreviewAt.current = -Infinity;
    onChange(currentVolume.current);
  }, [onChange]);

  useEffect(() => {
    if (dirty.current) return;
    currentVolume.current = volume;
    setDisplayVolume(volume);
  }, [volume]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame: number | null = null;
    let delta = 0;

    const flush = () => {
      frame = null;
      const next = clampVolume(currentVolume.current - delta / 650);
      delta = 0;
      if (next === currentVolume.current) return;
      currentVolume.current = next;
      dirty.current = true;
      setDisplayVolume(next);
      previewVolume();
    };

    const finish = () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      if (frame !== null) {
        cancelAnimationFrame(frame);
        flush();
      }
      if (dirty.current) {
        dirty.current = false;
        commitVolume();
      }
    };

    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      onOpenChange(true);
      delta += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      if (frame === null) frame = requestAnimationFrame(flush);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(finish, 140);
    };

    root.addEventListener("wheel", wheel, { passive: false });
    root.addEventListener("pointerdown", finish);
    root.addEventListener("keydown", finish);
    return () => {
      finish();
      root.removeEventListener("wheel", wheel);
      root.removeEventListener("pointerdown", finish);
      root.removeEventListener("keydown", finish);
    };
  }, [previewVolume, commitVolume, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, onOpenChange]);

  function updateFromPointer(clientY: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect?.height) return;
    const next = clampVolume((rect.bottom - clientY) / rect.height);
    currentVolume.current = next;
    dirty.current = true;
    setDisplayVolume(next);
    previewVolume();
  }

  function finishDrag() {
    drag.current = null;
    if (rootRef.current && window.matchMedia("(hover: hover)").matches && !rootRef.current.matches(":hover")) onOpenChange(false);
    if (dirty.current) {
      dirty.current = false;
      commitVolume();
    }
  }

  const level = Math.round(displayVolume * 100);

  return (
    <div ref={rootRef} className={styles.control} data-open={open}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onOpenChange(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && drag.current === null) onOpenChange(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node) && !event.currentTarget.matches(":hover")) onOpenChange(false);
      }}
    >
      <div className={styles.pill} aria-hidden="true" />
      <div className={styles.slider}
        role="slider"
        aria-label="Player volume"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level}
        aria-valuetext={`${level}%`}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = event.pointerId;
          updateFromPointer(event.clientY);
        }}
        onPointerMove={(event) => {
          if (drag.current === event.pointerId) updateFromPointer(event.clientY);
        }}
        onPointerUp={(event) => {
          if (drag.current === event.pointerId) finishDrag();
        }}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onKeyDown={(event) => {
          let next = currentVolume.current;
          switch (event.key) {
            case "ArrowUp":
            case "ArrowRight": next += .01; break;
            case "ArrowDown":
            case "ArrowLeft": next -= .01; break;
            case "PageUp": next += .1; break;
            case "PageDown": next -= .1; break;
            case "Home": next = 0; break;
            case "End": next = 1; break;
            default: return;
          }
          event.preventDefault();
          event.stopPropagation();
          next = clampVolume(next);
          currentVolume.current = next;
          setDisplayVolume(next);
          commitVolume();
        }}
      >
        <div ref={trackRef} className={styles.track}>
          <div className={styles.level} style={{ height: `${displayVolume * 100}%` }} />
        </div>
      </div>
      <SongActionButton label="Volume" aria-expanded={open} className={styles.trigger}
        style={{ "--filmwave-song-card-action-hover-bg": "transparent" } as React.CSSProperties}
        onClick={(event) => {
          if (event.detail === 0 || !window.matchMedia("(hover: hover)").matches) onOpenChange(!open);
          else onOpenChange(true);
        }}
      >
        <VolumeIcon muted={displayVolume === 0} size={20} strokeWidth={1.35} className="[--filmwave-player-action-icon-color:currentColor]" />
      </SongActionButton>
    </div>
  );
}
