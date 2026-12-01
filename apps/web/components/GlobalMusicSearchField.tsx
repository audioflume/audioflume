"use client";

import type { FormEventHandler, ReactNode, Ref } from "react";
import XIcon from "@/components/icons/XIcon";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";

export const GLOBAL_MUSIC_SEARCH_PLACEHOLDER =
  "Search by mood, genre, or scene";

type GlobalMusicSearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
  clearButtonClassName?: string;
  showSubmitArrow?: boolean;
  trailingContent?: ReactNode;
  placeholder?: string;
  ariaLabel?: string;
  clearLabel?: string;
  variant?: "standard" | "modal" | "utility" | "custom";
};

export default function GlobalMusicSearchField({
  value,
  onChange,
  onClear,
  onSubmit,
  inputRef,
  className = "audioflume-home-reference-searchbar-field",
  clearButtonClassName = "audioflume-home-reference-searchbar-clear",
  showSubmitArrow = false,
  trailingContent,
  placeholder = GLOBAL_MUSIC_SEARCH_PLACEHOLDER,
  ariaLabel = placeholder,
  clearLabel = "Clear search",
  variant = "custom",
}: GlobalMusicSearchFieldProps) {
  const standard = variant !== "custom";
  const fieldClassName = [
    standard ? "filmwave-web-search-field" : "",
    standard ? `filmwave-web-search-field--${variant}` : "",
    className,
  ].filter(Boolean).join(" ");
  const content = (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg>
      <input
        ref={inputRef}
        type={variant === "modal" || variant === "utility" ? "text" : "search"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        data-transparent-input={standard ? true : undefined}
      />
      {value.length > 0 ? (
        <button
          type="button"
          className={[standard ? "filmwave-web-search-clear" : "", clearButtonClassName].filter(Boolean).join(" ")}
          onClick={(event) => {
            if (variant === "utility") {
              event.preventDefault();
              event.stopPropagation();
              const input = event.currentTarget.parentElement?.querySelector("input");
              onClear();
              window.requestAnimationFrame(() => input?.focus());
            } else {
              onClear();
            }
          }}
          aria-label={clearLabel}
        >
          <XIcon size={8} strokeWidth={1.4} />
        </button>
      ) : null}
      {onSubmit && showSubmitArrow ? (
        <button type="submit" className="audioflume-home-landing-search-submit" aria-label="Submit music search">
          <ArrowUpRightIcon size={18} strokeWidth={1.5} />
        </button>
      ) : null}
      {trailingContent}
    </>
  );

  return onSubmit ? (
    <form className={fieldClassName} onSubmit={onSubmit}>
      {content}
    </form>
  ) : trailingContent ? (
    <div className={fieldClassName}>
      {content}
    </div>
  ) : (
    <label className={fieldClassName}>
      {content}
    </label>
  );
}
