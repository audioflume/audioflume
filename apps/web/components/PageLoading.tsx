"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { usePlayer } from "@/context/PlayerContext";

type PageLoadingProps = ComponentProps<typeof LoadingSpinner>;

export default function PageLoading(props: PageLoadingProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { currentSong } = usePlayer();
  const playerVisible = Boolean(currentSong);
  const [height, setHeight] = useState(144);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let frame = 0;
    const player = document.querySelector<HTMLElement>(".filmwave-web-music-player");

    const measure = () => {
      const viewportHeight = document.documentElement.clientHeight;
      const playerTop = player?.getBoundingClientRect().top;
      const bottom = playerVisible
        ? Math.min(viewportHeight, playerTop ?? viewportHeight - 72)
        : viewportHeight;
      const top = container.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(144, Math.floor(bottom - top)));
    };

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    measure();
    const observer = new ResizeObserver(schedule);
    for (let parent = container.parentElement; parent; parent = parent.parentElement) {
      observer.observe(parent);
    }
    if (player) observer.observe(player);
    window.addEventListener("resize", schedule);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [playerVisible]);

  return (
    <div ref={containerRef} className="flex w-full min-w-0 items-center justify-center" style={{ minHeight: height }}>
      <LoadingSpinner {...props} />
    </div>
  );
}
