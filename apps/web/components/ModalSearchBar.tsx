"use client";

import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";

type ModalSearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  clearLabel?: string;
  className?: string;
};

export default function ModalSearchBar({
  value,
  onChange,
  placeholder = "Search",
  clearLabel = "Clear search",
  className = "",
}: ModalSearchBarProps) {
  return (
    <GlobalMusicSearchField
      variant="modal"
      className={className}
      clearButtonClassName=""
      value={value}
      onChange={onChange}
      onClear={() => onChange("")}
      placeholder={placeholder}
      clearLabel={clearLabel}
    />
  );
}
