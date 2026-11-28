"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";

type GlobalMusicSearchProps = {
  fieldClassName?: string;
  clearButtonClassName?: string;
  showSubmitArrow?: boolean;
  variant?: "standard" | "custom";
};

export default function GlobalMusicSearch({
  fieldClassName,
  clearButtonClassName,
  showSubmitArrow = false,
  variant = "custom",
}: GlobalMusicSearchProps = {}) {
  const router = useRouter();
  const [query, setQuery] = useState("");

  return (
    <GlobalMusicSearchField
      variant={variant}
      value={query}
      onChange={setQuery}
      onClear={() => setQuery("")}
      className={fieldClassName}
      clearButtonClassName={clearButtonClassName}
      showSubmitArrow={showSubmitArrow}
      onSubmit={(event) => {
        event.preventDefault();

        const cleanQuery = query.trim();
        router.push(
          cleanQuery
            ? `/music?search=${encodeURIComponent(cleanQuery)}`
            : "/music",
        );
      }}
    />
  );
}
