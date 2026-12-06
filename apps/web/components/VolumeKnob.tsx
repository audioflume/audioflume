"use client";

import { useEffect, useRef } from "react";
import styles from "./VolumeKnob.module.css";

type Props = {
  volume: number;
  onChange: (volume: number) => void;
};

function clampVolume(value: number) {
  return Math.max(0, Math.min(1, value));
}

export default function VolumeKnob({ volume, onChange }: Props) {
  const knobRef = useRef<HTMLDivElement>(null);
  const currentVolume = useRef(volume);
  const drag = useRef<{ pointerId: number; x: number; y: number; volume: number } | null>(null);

  useEffect(() => {
    currentVolume.current = volume;
  }, [volume]);

  function updateVolume(value: number) {
    const next = clampVolume(value);
    currentVolume.current = next;
    onChange(next);
  }

  useEffect(() => {
    const knob = knobRef.current;
    if (!knob) return;
    let frame = 0;
    let target = currentVolume.current;
    const animate = () => {
      const difference = target - currentVolume.current;
      const next = Math.abs(difference) < .0005 ? target : currentVolume.current + difference * .32;
      currentVolume.current = next;
      onChange(next);
      frame = next === target ? 0 : requestAnimationFrame(animate);
    };
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaY === 0) return;
      event.preventDefault();
      event.stopPropagation();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      if (!frame) target = currentVolume.current;
      target = clampVolume(target - delta / 1800);
      if (!frame) frame = requestAnimationFrame(animate);
    };
    knob.addEventListener("wheel", handleWheel, { passive: false });
    const stopWheel = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    knob.addEventListener("pointerdown", stopWheel);
    knob.addEventListener("keydown", stopWheel);
    return () => {
      stopWheel();
      knob.removeEventListener("wheel", handleWheel);
      knob.removeEventListener("pointerdown", stopWheel);
      knob.removeEventListener("keydown", stopWheel);
    };
  }, [onChange]);

  const level = Math.round(volume * 100);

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
        {volume > 0 && (
          <path className={styles.progress} d="M5 44 A39 39 0 0 1 83 44" pathLength="100" strokeDasharray={`${volume * 100} 100`} />
        )}
        <circle className={styles.face} cx="44" cy="44" r="30" />
        <line className={styles.marker} x1="44" y1="19" x2="44" y2="26" transform={`rotate(${-90 + volume * 180} 44 44)`} />
        <text className={styles.value} x="44" y="47" textAnchor="middle" dominantBaseline="middle">{level}%</text>
      </svg>
    </div>
  );
}
