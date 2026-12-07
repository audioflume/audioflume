"use client";

import { BackendInput } from "@/components/backend/BackendControls";
import { SongFormSection } from "@/components/backend/SongFormSection";

export type ArtistSongLicenseType = "standard" | "premium";

const LICENSE_OPTIONS: Array<{
  value: ArtistSongLicenseType;
  title: string;
  description: string;
}> = [
  {
    value: "standard",
    title: "Standard License",
    description:
      "Included in the subscription library under the standard license.",
  },
  {
    value: "premium",
    title: "Artist Premium",
    description:
      "Licensed individually through the premium artist catalogue.",
  },
];

export default function ArtistSongLicenseSelector({
  value,
  onChange,
  price,
  onPriceChange,
  disabled = false,
  error = "",
}: {
  value: ArtistSongLicenseType;
  onChange: (value: ArtistSongLicenseType) => void;
  price: string;
  onPriceChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  return (
    <SongFormSection
      title="License"
      bodyClassName="grid gap-3 md:grid-cols-2"
    >
      {LICENSE_OPTIONS.map((option) => {
        const selected = value === option.value;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`flex min-h-[92px] items-start justify-between gap-4 rounded-[3px] border-[1.25px] bg-[var(--bg-primary)] p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
              selected
                ? "border-[var(--text-primary)]"
                : "border-[var(--border)] hover:border-[var(--text-secondary)]"
            }`}
          >
            <span className="min-w-0">
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                {option.title}
              </span>
              <span className="mt-1.5 block text-[11px] leading-5 text-[var(--text-muted)]">
                {option.description}
              </span>
            </span>

            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.25px] ${
                selected
                  ? "border-[var(--text-primary)]"
                  : "border-[var(--border)]"
              }`}
            >
              {selected ? (
                <span className="h-2 w-2 rounded-full bg-[var(--text-primary)]" />
              ) : null}
            </span>
          </button>
        );
      })}

      {value === "premium" && (
        <label className="md:col-span-2 grid gap-2">
          <span className="text-xs font-medium">License price (USD)</span>
          <BackendInput type="text" inputMode="decimal" value={price} onChange={event => onPriceChange(event.target.value)} placeholder="0.00" disabled={disabled} />
          <span className="text-[11px] text-[var(--text-muted)]">Online &amp; client projects. Extended or custom use is individually quoted.</span>
        </label>
      )}
      {error ? (
        <div className="md:col-span-2 text-[10px] leading-4 text-[var(--status-error,#dc584f)]">
          {error}
        </div>
      ) : null}
    </SongFormSection>
  );
}
