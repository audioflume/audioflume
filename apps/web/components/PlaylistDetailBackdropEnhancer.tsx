"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import PlaylistSimilarSounds from "@/components/PlaylistSimilarSounds";
import useAverageImageColor from "@/hooks/useAverageImageColor";

export default function PlaylistDetailBackdropEnhancer() {
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [showSimilarSounds, setShowSimilarSounds] = useState(false);
  const [exploreHref, setExploreHref] = useState<string | undefined>();
  const { averageColor, isReady } = useAverageImageColor(coverImageUrl);
  const backdropReady = Boolean(coverImageUrl && isReady);

  useEffect(() => {
    let frame = 0;

    function syncPlaylistDetail() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const nextStage = document.querySelector<HTMLElement>(
          ".playlist-detail-page .playlist-detail-stage",
        );
        const coverImage = nextStage?.querySelector<HTMLImageElement>(
          ".playlist-detail-cover img",
        );
        const coverVideo = nextStage?.querySelector<HTMLVideoElement>(
          ".playlist-detail-cover video",
        );
        const nextCoverImageUrl =
          coverImage?.currentSrc ||
          coverImage?.src ||
          coverVideo?.poster ||
          null;

        setStage((currentStage) =>
          currentStage === nextStage ? currentStage : nextStage,
        );
        setCoverImageUrl((currentUrl) =>
          currentUrl === nextCoverImageUrl ? currentUrl : nextCoverImageUrl,
        );
        setExploreHref(nextStage?.dataset.exploreSimilarHref);
        setShowSimilarSounds(
          Boolean(nextStage?.querySelector(".playlist-detail-title")),
        );
      });
    }

    syncPlaylistDetail();
    const observer = new MutationObserver(syncPlaylistDetail);
    observer.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ["src", "poster", "data-explore-similar-href"],
    });

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!stage) return;

    stage.style.removeProperty("background");
    stage.style.removeProperty("background-image");
    stage.style.removeProperty("background-color");
    stage.classList.toggle("is-backdrop-ready", backdropReady);
    stage.style.setProperty(
      "--playlist-detail-average-color",
      backdropReady ? averageColor : "var(--bg-primary)",
    );
    stage.style.setProperty(
      "--playlist-detail-cover-image",
      backdropReady && coverImageUrl
        ? `url(${JSON.stringify(coverImageUrl)})`
        : "none",
    );

    return () => {
      stage.classList.remove("is-backdrop-ready");
    };
  }, [averageColor, backdropReady, coverImageUrl, stage]);

  useEffect(() => {
    if (!stage?.closest(".is-album-cover-layout")) return;

    const cover = stage.querySelector<HTMLElement>(".playlist-detail-cover");
    const songSection = stage.querySelector<HTMLElement>(".playlist-detail-section");
    const cardInner = stage.querySelector<HTMLElement>(".playlist-detail-card-inner");
    let frame = 0;

    function measureBackdrop() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (!stage) return;
        const stageTop = stage.getBoundingClientRect().top;
        const coverBounds = cover?.getBoundingClientRect();
        const bottom = coverBounds && coverBounds.height > 0
          ? coverBounds.bottom
          : songSection?.getBoundingClientRect().top;
        if (bottom !== undefined && bottom > stageTop) {
          stage.style.setProperty("--playlist-backdrop-measured-height", `${Math.ceil(bottom - stageTop)}px`);
        }
      });
    }

    const observer = new ResizeObserver(measureBackdrop);
    for (const element of [stage, cardInner, cover, songSection]) {
      if (element) observer.observe(element);
    }
    measureBackdrop();

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      stage.style.removeProperty("--playlist-backdrop-measured-height");
    };
  }, [stage, coverImageUrl, showSimilarSounds]);

  useEffect(() => {
    if (!stage?.closest(".is-album-cover-layout")) return;

    let frame: number | null = null;

    function updateParallax() {
      frame = null;
      if (!stage) return;
      const scrollDistance = Math.max(0, -stage.getBoundingClientRect().top);
      stage.style.setProperty("--playlist-backdrop-parallax-offset", `${scrollDistance * 0.35}px`);
    }

    function scheduleParallax() {
      if (frame === null) frame = window.requestAnimationFrame(updateParallax);
    }

    scheduleParallax();
    window.addEventListener("scroll", scheduleParallax, { passive: true, capture: true });
    window.addEventListener("resize", scheduleParallax);

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleParallax, true);
      window.removeEventListener("resize", scheduleParallax);
      stage.style.removeProperty("--playlist-backdrop-parallax-offset");
    };
  }, [stage]);

  if (!stage || !showSimilarSounds) return null;

  return createPortal(<PlaylistSimilarSounds exploreHref={exploreHref} />, stage);
}
