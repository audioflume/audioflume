"use client";

import { useEffect, useState } from "react";

export function useCmsSectionCollapsed(section: string) {
  const storageKey = `audioflume:cms:collapsed:${section}`;
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(storageKey) === "true");
    } catch {
      setCollapsed(false);
    }
  }, [storageKey]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(storageKey, String(next));
    } catch {
      // Keep the section usable when browser storage is unavailable.
    }
  }

  return [collapsed, toggleCollapsed] as const;
}
