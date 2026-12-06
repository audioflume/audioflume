"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const storageKey = "audioflume:last-frontend-page";

function isFrontendPath(pathname: string) {
  return pathname === "/" || (
    /^\/(?:discover[23]?|music|sound-fx|artists|artist2|albums|curated-playlists|community-playlists|playlists|favorites|projects|licenses|pricing|founding-artists)(?:\/|$)/.test(pathname) &&
    !/^\/artists\/(?:dashboard|apply|claim)(?:\/|$)/.test(pathname)
  );
}

export function getLastFrontendPage(): string {
  try {
    const stored = sessionStorage.getItem(storageKey);
    if (!stored || !stored.startsWith("/") || stored.startsWith("//")) return "/discover";
    const url = new URL(stored, window.location.origin);
    if (url.origin === window.location.origin && isFrontendPath(url.pathname)) {
      return url.pathname + url.search + url.hash;
    }
  } catch {}
  return "/discover";
}

export default function LastFrontendPage() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams?.toString();

  useEffect(() => {
    function remember() {
      const { pathname, search, hash } = window.location;
      if (!isFrontendPath(pathname)) return;
      try { sessionStorage.setItem(storageKey, pathname + search + hash); } catch {}
    }
    remember();
    window.addEventListener("hashchange", remember);
    window.addEventListener("pagehide", remember);
    return () => {
      window.removeEventListener("hashchange", remember);
      window.removeEventListener("pagehide", remember);
    };
  }, [pathname, query]);

  return null;
}
