"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./VolumeKnob.module.css";

type Props = {
  volume: number;
  onChange: (volume: number, previewOnly?: boolean) => void;
};

function clampVolume(value: number) {
  return Math.max(0, Math.min(1, value));
}

export default function VolumeKnob({ volume, onChange }: Props) {
  const knobRef = useRef<HTMLDivElement>(null);
  const gradientId = useId();
  const currentVolume = useRef(volume);
  const [displayVolume, setDisplayVolume] = useState(volume);
  const drag = useRef<{ pointerId: number; x: number; y: number; volume: number } | null>(null);

  useEffect(() => {
    currentVolume.current = volume;
    setDisplayVolume(volume);
  }, [volume]);

  function updateVolume(value: number) {
    const next = clampVolume(value);
    currentVolume.current = next;
    setDisplayVolume(next);
    onChange(next);
  }

  useEffect(() => {
    const knob = knobRef.current;
    if (!knob) return;
    let frame: number | null = null;
    let commitTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingDelta = 0;
    let dirty = false;

    const flushWheel = () => {
      frame = null;
      const next = clampVolume(currentVolume.current - pendingDelta / 650);
      pendingDelta = 0;
      if (next === currentVolume.current) return;
      currentVolume.current = next;
      dirty = true;
      setDisplayVolume(next);
      onChange(next, true);
    };

    const finishWheel = () => {
      if (commitTimer !== null) clearTimeout(commitTimer);
      commitTimer = null;
      if (frame !== null) {
        cancelAnimationFrame(frame);
        flushWheel();
      }
      if (dirty) {
        dirty = false;
        onChange(currentVolume.current);
      }
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaY === 0) return;
      event.preventDefault();
      event.stopPropagation();
      pendingDelta += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      if (frame === null) frame = requestAnimationFrame(flushWheel);
      if (commitTimer !== null) clearTimeout(commitTimer);
      commitTimer = setTimeout(finishWheel, 140);
    };

    knob.addEventListener("wheel", handleWheel, { passive: false });
    knob.addEventListener("pointerdown", finishWheel);
    knob.addEventListener("keydown", finishWheel);
    return () => {
      finishWheel();
      knob.removeEventListener("wheel", handleWheel);
      knob.removeEventListener("pointerdown", finishWheel);
      knob.removeEventListener("keydown", finishWheel);
    };
  }, [onChange]);

  const level = Math.round(displayVolume * 100);

  return (
    <div
      ref={knobRef}
      className={styles.knob}
      role="slider"
      tabIndex={0}
      aria-label="Player volume"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={level}
      aria-valuetext={`${level}%`}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          volume: currentVolume.current,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.pointerId !== event.pointerId) return;
        updateVolume(start.volume + (event.clientX - start.x + start.y - event.clientY) / 160);
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      }}
      onPointerCancel={() => { drag.current = null; }}
      onLostPointerCapture={() => { drag.current = null; }}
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
        updateVolume(next);
      }}
    >
      <svg className={styles.dial} viewBox="0 0 88 80" aria-hidden="true">
        <path className={styles.track} d="M5 44 A39 39 0 0 1 83 44" pathLength="100" />
        {displayVolume > 0 && (
          <path className={styles.progress} d="M5 44 A39 39 0 0 1 83 44" pathLength="100" strokeDasharray={`${displayVolume * 100} 100`} />
        )}
        <defs>
          <linearGradient id={`${gradientId}-face`} x1="0%" y1="0%" x2="100%" y2="85%">
            <stop className={styles.faceShade} offset="0%" />
            <stop className={styles.faceMid} offset="48%" />
            <stop className={styles.faceHighlight} offset="100%" />
          </linearGradient>
          <linearGradient id={`${gradientId}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop className={styles.rimHighlight} offset="0%" />
            <stop className={styles.rimShade} offset="100%" />
          </linearGradient>
        </defs>
        <circle className={styles.face} cx="44" cy="44" r="30" fill={`url(#${gradientId}-face)`} stroke={`url(#${gradientId}-rim)`} />
        <line className={styles.marker} x1="44" y1="19" x2="44" y2="26" transform={`rotate(${-90 + displayVolume * 180} 44 44)`} />
      </svg>
      <span className={styles.value} aria-hidden="true">{level}</span>
    </div>
  );
}
