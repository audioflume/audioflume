"use client";
import { Children, cloneElement, isValidElement, useRef, type ReactNode } from "react";
import ShelfIndicatorNavigation from "@/components/ShelfIndicatorNavigation";
import styles from "./SlidingShelfShell.module.css";
import navigationStyles from "./ShelfIndicatorNavigation.module.css";

type Props = { children: ReactNode; label: string; itemCount: number; disabled?: boolean; perCardArrows?: boolean; fullWidthScrollbar?: boolean };

export default function SlidingShelfShell({ children, label, itemCount, disabled = false, perCardArrows = false, fullWidthScrollbar = false }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const slide = (direction: number, cardIndex?: number) => {
    const el = scroller.current;
    if (!el) return;

    const current = el.scrollLeft;
    const inset = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const bounds = el.getBoundingClientRect();
    const starts = Array.from(el.children, (child) =>
      child.getBoundingClientRect().left - bounds.left + current - inset,
    );
    const target = cardIndex !== undefined
      ? starts[cardIndex + direction]
      : direction > 0
        ? starts.find((start) => start > current + 2)
        : starts.findLast((start) => start < current - 2);

    if (target !== undefined) {
      el.scrollTo({ left: target, behavior: "smooth" });
    }
  };

  return (
    <div className={styles.shelf}>
      
      <div ref={scroller} className={styles.scroller} aria-label={label}>
        {perCardArrows ? Children.map(children, (child, index) => {
          if (!isValidElement<{ children?: ReactNode }>(child)) return child;
          return cloneElement(child, {}, child.props.children,
            <div className={navigationStyles.sideNavigation} aria-label={`${label} navigation`}>
              <button type="button" onClick={() => slide(-1, index)} disabled={disabled || index === 0} aria-label={`Previous ${label}`}>
                <svg width="8" height="12" viewBox="8 5 8 14" fill="none" aria-hidden="true">
                  <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="butt" strokeLinejoin="miter" />
                </svg>
              </button>
              <button type="button" onClick={() => slide(1, index)} disabled={disabled || index >= itemCount - 1} aria-label={`Next ${label}`}>
                <svg width="8" height="12" viewBox="8 5 8 14" fill="none" aria-hidden="true">
                  <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="butt" strokeLinejoin="miter" />
                </svg>
              </button>
            </div>
          );
        }) : children}
      </div>
      {!perCardArrows && <ShelfIndicatorNavigation label={label} itemCount={itemCount} scrollerRef={scroller} onPrev={() => slide(-1)} onNext={() => slide(1)} disabled={disabled} />}
      {perCardArrows && fullWidthScrollbar && itemCount > 1 && <ShelfIndicatorNavigation label={label} itemCount={itemCount} scrollerRef={scroller} onPrev={() => slide(-1)} onNext={() => slide(1)} disabled={disabled} sideArrows={false} fullWidthScrollbar progressScrollbar />}
    </div>
  );
}
