"use client";
import { useEffect, useRef, type ReactNode } from "react";
import ShelfIndicatorNavigation from "@/components/ShelfIndicatorNavigation";
import styles from "./SlidingShelfShell.module.css";

type Props = { children: ReactNode; label: string; itemCount: number; disabled?: boolean; fadeAdjacentOnIdle?: boolean };

export default function SlidingShelfShell({ children, label, itemCount, disabled = false, fadeAdjacentOnIdle = false }: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !fadeAdjacentOnIdle) return;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;

    const settle = () => {
      const inset = parseFloat(getComputedStyle(el).paddingLeft) || 0;
      const edge = el.getBoundingClientRect().left + inset;
      const cards = Array.from(el.children) as HTMLElement[];
      const nearest = cards.reduce<HTMLElement | null>((best, card) =>
        !best || Math.abs(card.getBoundingClientRect().left - edge) <
          Math.abs(best.getBoundingClientRect().left - edge) ? card : best,
        null);
      cards.forEach(card => {
        card.toggleAttribute("data-adjacent-idle", card !== nearest);
      });
    };

    const onScroll = () => {
      el.querySelectorAll("[data-adjacent-idle]").forEach(card => card.removeAttribute("data-adjacent-idle"));
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 160);
    };

    settle();
    el.addEventListener("scroll", onScroll, { passive: true });
    const observer = new ResizeObserver(onScroll);
    observer.observe(el);

    return () => {
      clearTimeout(settleTimer);
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.querySelectorAll("[data-adjacent-idle]").forEach(card => card.removeAttribute("data-adjacent-idle"));
    };
  }, [fadeAdjacentOnIdle, itemCount]);

  const slide = (direction: number) => {
    const el = scroller.current;
    if (!el) return;

    const current = el.scrollLeft;
    const inset = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const bounds = el.getBoundingClientRect();
    const starts = Array.from(el.children, (child) =>
      child.getBoundingClientRect().left - bounds.left + current - inset,
    );
    const target = direction > 0
      ? starts.find((start) => start > current + 2)
      : starts.findLast((start) => start < current - 2);

    if (target !== undefined) {
      el.scrollTo({ left: target, behavior: "smooth" });
    }
  };

  return (
    <div className={styles.shelf}>
      
      <div ref={scroller} className={styles.scroller} aria-label={label}>{children}</div>
      <ShelfIndicatorNavigation label={label} itemCount={itemCount} scrollerRef={scroller} onPrev={() => slide(-1)} onNext={() => slide(1)} disabled={disabled} />
    </div>
  );
}
