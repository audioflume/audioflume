"use client";

import { useState } from "react";

export function useCmsSectionCollapsed(section: string) {
  const storageKey = `audioflume:cms:collapsed:${section}`;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) === "true";
    } catch {
      return false;
    }
  });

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
