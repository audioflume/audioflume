"use client";

import { useEffect, useState } from "react";
import styles from "../discover3/Discover3.module.css";

const FLASH_INTERVAL_MS = 140;

export default function HumanMadeFlashHeading() {
  const [images, setImages] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [motionAllowed, setMotionAllowed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotionAllowed(!media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!motionAllowed) return;
    let active = true;
    const controller = new AbortController();

    fetch("/api/home-flash-images", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load flash images");
        return response.json() as Promise<{ images?: unknown }>;
      })
      .then(async (data) => {
        if (!Array.isArray(data.images)) return [];
        const urls = data.images.filter((url): url is string => typeof url === "string");
        const loaded = await Promise.all(urls.map((url) =>
          new Promise<string | null>((resolve) => {
            const image = new window.Image();
            image.onload = () => resolve(url);
            image.onerror = () => resolve(null);
            image.src = url;
          }),
        ));
        return loaded.filter((url): url is string => url !== null);
      })
      .then((loaded) => {
        if (active) {
          setIndex(0);
          setImages(loaded);
        }
      })
      .catch(() => {
        if (active) setImages([]);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [motionAllowed]);

  useEffect(() => {
    if (!motionAllowed || images.length <= 1) return;
    const interval = window.setInterval(() => {
      setIndex((value) => (value + 1) % images.length);
    }, FLASH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [motionAllowed, images]);

  const currentImage = motionAllowed ? images[index % images.length] : undefined;

  return (
    <h1
      className={currentImage ? styles.flashHeading : undefined}
      style={currentImage ? { backgroundImage: `url("${currentImage}")` } : undefined}
    >
      Human Made
    </h1>
  );
}
