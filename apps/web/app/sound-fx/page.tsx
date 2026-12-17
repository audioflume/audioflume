"use client";

import { MusicListShell, SongActionButton, SongCardWaveform } from "@filmwave/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import discoverStyles from "../discover3/Discover3.module.css";
import layerStyles from "../layers/Layers.module.css";
import { previewLayerPacks } from "../layers/previewLayerPacks";
import DropdownShell from "@/components/DropdownShell";

import "@/components/curated/curated-browse-filters.css";
import "../home-page.css";
import "../web-music-song-cards.css";
import "../music/music-library-redesign.css";
import styles from "./SoundFx.module.css";

const SOUND_FX_CATEGORIES = [
  "Ambience",
  "Atmospheres",
  "Downlifters",
  "Drones",
  "Environmental",
  "Foley",
  "Glitches",
  "Hits",
  "Human",
  "Impacts",
  "Interface",
  "Mechanical",
  "Nature",
  "Pulses",
  "Rhythmic Elements",
  "Risers",
  "Sonic Accents",
  "Sound Design",
  "Stingers",
  "Tonal Textures",
  "Transitions",
  "Whooshes",
] as const;

const SOUND_FX_FILTER_GROUPS = [
  { id: "instrument", label: "Instruments", options: [...new Set(previewLayerPacks.flatMap((pack) => pack.loops.map((loop) => loop.instrument)))].sort() },
  { id: "genre", label: "Genres", options: [...new Set(previewLayerPacks.flatMap((pack) => pack.genres))].sort() },
  { id: "key", label: "Key", options: [...new Set(previewLayerPacks.map((pack) => pack.key))].sort() },
  { id: "bpm", label: "BPM", options: [...new Set(previewLayerPacks.map((pack) => pack.bpm))].sort((a, b) => a - b).map(String) },
] as const;

type FilterId = typeof SOUND_FX_FILTER_GROUPS[number]["id"];

// Illustrative sound effects for the layout; audio assets are not connected yet.
const previewSoundEffects = [
  { id: "city-ambience", name: "Distant City Ambience", category: "Ambience", format: "Loopable", duration: "0:42", artwork: previewLayerPacks[1].artwork },
  { id: "cinematic-impact", name: "Deep Cinematic Impact", category: "Impacts", format: "One-shot", duration: "3.4s", artwork: previewLayerPacks[0].artwork },
  { id: "air-riser", name: "Reverse Air Riser", category: "Risers", format: "One-shot", duration: "8.2s", artwork: previewLayerPacks[2].artwork },
  { id: "analog-drone", name: "Low Analog Drone", category: "Drones", format: "Sustained", duration: "0:34", artwork: previewLayerPacks[0].artwork },
  { id: "metal-slam", name: "Metal Door Slam", category: "Mechanical", format: "One-shot", duration: "1.2s", artwork: previewLayerPacks[1].artwork },
  { id: "digital-interference", name: "Digital Interference", category: "Glitches", format: "One-shot", duration: "2.8s", artwork: previewLayerPacks[2].artwork },
  { id: "forest-wind", name: "Wind in the Pines", category: "Nature", format: "Loopable", duration: "0:56", artwork: previewLayerPacks[0].artwork },
  { id: "sub-hit", name: "Sub Bass Hit", category: "Hits", format: "One-shot", duration: "1.6s", artwork: previewLayerPacks[1].artwork },
  { id: "cloth-movement", name: "Cloth Movement", category: "Foley", format: "One-shot", duration: "2.1s", artwork: previewLayerPacks[2].artwork },
  { id: "metal-whoosh", name: "Metallic Whoosh", category: "Whooshes", format: "One-shot", duration: "2.6s", artwork: previewLayerPacks[1].artwork },
] as const;

const PLACEHOLDER_WAVEFORM_OPTIONS = { barWidth: 1, barGap: 1.5 };

function PlaceholderWaveform({ variation }: { variation: number }) {
  const peaks = useMemo(() => Array.from({ length: 240 }, (_, index) => {
    const progress = index / 239;
    const envelope = variation % 3 === 0
      ? 0.35 + 0.65 * Math.sin(progress * Math.PI)
      : variation % 3 === 1
        ? Math.exp(-progress * 3)
        : 0.15 + 0.85 * progress;
    const noise = Math.sin((index + 1) * 12.9898 + variation * 78.233) * 43758.5453;
    const peak = 0.1 + 0.9 * (noise - Math.floor(noise));
    const dynamics = 0.65 + 0.35 * Math.sin(index * 0.13 + variation);
    return peak * dynamics * envelope;
  }), [variation]);

  return (
    <div className={`filmwave-song-wave-wrap ${styles.placeholderWaveform}`} aria-hidden="true">
      <div className="filmwave-song-wave">
        <SongCardWaveform peaks={peaks} progress={0} options={PLACEHOLDER_WAVEFORM_OPTIONS} />
      </div>
    </div>
  );
}

export default function SoundFxPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [openFilter, setOpenFilter] = useState<FilterId | null>(null);
  const [filters, setFilters] = useState<Partial<Record<FilterId, string[]>>>({});

  function toggleFilter(id: FilterId, value: string) {
    setFilters((current) => {
      const selected = current[id] ?? [];
      return {
        ...current,
        [id]: selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value],
      };
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanSearch = search.trim();

    router.push(
      cleanSearch
        ? `/sound-fx?search=${encodeURIComponent(cleanSearch)}`
        : "/sound-fx",
    );
  }

  function handleCategoryFilterClick(option: string) {
    router.push(`/sound-fx?category=${encodeURIComponent(option)}`);
  }

  return (
    <main className="sound-fx-discover-top min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <style>{`
        .sound-fx-discover-content {
          --discover3-gutter: var(--filmwave-page-gutter, 60px);
          min-height: 100vh;
          padding-top: calc(var(--filmwave-header-height, 75px) + 40px);
          transition: margin-left 200ms ease;
        }

        .sound-fx-browser-controls {
          margin-inline: var(--discover3-gutter);
        }

        .sound-fx-browser-title {
          margin: 0 0 24px;
          font-size: 32px;
          font-weight: 500;
          line-height: 1.2;
          letter-spacing: -0.03em;
        }

        .sound-fx-search {
          display: grid;
          width: 100%;
          height: 64px;
          grid-template-columns: minmax(0, 1fr) 58px;
          align-items: center;
          margin-bottom: 28px;
          border: 0;
          border-radius: 0;
          background: var(--filmwave-neutral-surface);
        }

        .sound-fx-categories {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }

        .sound-fx-results-summary {
          margin: 32px var(--discover3-gutter) 0;
          padding-bottom: 16px;
          border-bottom: 1px solid var(--filmwave-border-color);
          color: var(--text-muted);
          font-size: 14px;
        }

        .sound-fx-song-list {
          margin-top: 16px;
          padding-bottom: calc(60px + var(--filmwave-sidebar-bottom-offset, 0px));
        }

        .sound-fx-search input {
          width: 100%;
          min-width: 0;
          height: 100%;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--filmwave-white);
          padding: 0 12px 0 30px;
          font-family: var(--font-aktiv-grotesk), sans-serif;
          font-size: 17px;
          font-weight: 400;
        }

        .sound-fx-search input::placeholder {
          color: light-dark(#aaa, var(--filmwave-web-search-muted, #444444));
          font-size: var(--filmwave-web-search-input-font-size);
          font-weight: var(--filmwave-web-search-input-font-weight);
          font-style: normal;
          letter-spacing: normal;
          opacity: 1;
        }

        .sound-fx-search button {
          display: inline-flex;
          width: 40px;
          height: 40px;
          align-items: center;
          justify-content: center;
          justify-self: end;
          margin-right: 12px;
          padding: 0;
          cursor: pointer;
          border: 0;
          border-radius: 999px;
          background: #202020;
          color: rgba(255, 255, 255, 0.62);
          font-family: var(--font-aktiv-grotesk), sans-serif;
          font-size: 22px;
          line-height: 1;
          transition:
            background-color 150ms ease,
            color 150ms ease,
            transform 150ms ease;
        }

        .sound-fx-search button:hover,
        .sound-fx-search button:focus-visible {
          background: #2b2b2b;
          color: var(--filmwave-white);
          transform: translateX(1px);
        }



        :where(html.light, html[data-theme="light"])
          .sound-fx-search {
          background: var(--filmwave-neutral-surface);
          box-shadow: none;
        }

        :where(html.light, html[data-theme="light"])
          .sound-fx-search input {
          color: var(--text-primary);
        }

        :where(html.light, html[data-theme="light"])
          .sound-fx-search button {
          background: var(--filmwave-neutral-surface);
          color: color-mix(in srgb, var(--filmwave-black) 62%, transparent);
        }

        :where(html.light, html[data-theme="light"])
          .sound-fx-search button:hover,
        :where(html.light, html[data-theme="light"])
          .sound-fx-search button:focus-visible {
          background: color-mix(
            in srgb,
            var(--filmwave-neutral-surface) 88%,
            var(--filmwave-black) 12%
          );
          color: var(--filmwave-black);
        }


      `}</style>

      <section className="sound-fx-discover-content">
        <div className="sound-fx-browser-controls">
          <h1 className="sound-fx-browser-title">Sound FX</h1>
          <form className="sound-fx-search" onSubmit={handleSubmit}>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search sound effects"
              aria-label="Search the sound effects library"
            />
            <button type="submit" aria-label="Search the sound effects library">
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className={layerStyles.filterRow} aria-label="Sound FX filters">
            {SOUND_FX_FILTER_GROUPS.map((group) => (
              <DropdownShell
                key={group.id}
                open={openFilter === group.id}
                onOpenChange={(open) => setOpenFilter((current) => open ? group.id : current === group.id ? null : current)}
                placement="bottom-start"
                className={layerStyles.filterMenu}
                elevateTrigger={false}
                trigger={({ open }) => (
                  <button
                    type="button"
                    className={`filmwave-web-discovery-pill ${layerStyles.filterPill}`}
                    aria-expanded={open}
                    aria-controls={open ? `sound-fx-filter-${group.id}` : undefined}
                    data-active={(filters[group.id]?.length ?? 0) > 0}
                  >
                    {group.label}{(filters[group.id]?.length ?? 0) > 0 ? ` (${(filters[group.id]?.length ?? 0)})` : ""}
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                      <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
                    </svg>
                  </button>
                )}
              >
                <div id={`sound-fx-filter-${group.id}`} className={layerStyles.filterOptions} role="group" aria-label={group.label}>
                  {group.options.map((option) => {
                    const selected = (filters[group.id] ?? []).includes(option);
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selected}
                        className={`fw-filter-option${selected ? " is-selected" : ""}`}
                        onClick={() => toggleFilter(group.id, option)}
                      >
                        <span className="fw-filter-option-check" aria-hidden="true">
                          {selected && (
                            <svg viewBox="0 0 24 24" width="10" height="10" fill="none" aria-hidden="true">
                              <path d="M5 12.5L9.5 17L19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                        <span className="fw-filter-option-label">{option}</span>
                      </button>
                    );
                  })}
                </div>
              </DropdownShell>
            ))}
          </div>

          <div
            className="sound-fx-categories"
            role="group"
            aria-label="Sound FX categories"
          >
            {SOUND_FX_CATEGORIES.map((option) => (
              <button
                key={option}
                type="button"
                className="filmwave-web-discovery-pill audioflume-music-active-filter-pill"
                onClick={() => handleCategoryFilterClick(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="sound-fx-results-summary">{previewSoundEffects.length} sound effects</div>

        <section className="sound-fx-song-list audioflume-home-reference-new-songs" aria-label="Sound effect layout preview">
          <div className={`${discoverStyles.songRows} audioflume-discover-music-rows ${layerStyles.loopList}`}>
            <MusicListShell title={null}>
              {previewSoundEffects.map((effect, index) => (
                <article className={`filmwave-song-card is-music-layout ${layerStyles.loopRow}`} key={effect.id}>
                  <div className="filmwave-song-cover">
                    <img src={effect.artwork} alt="" />
                  </div>
                  <div className="filmwave-song-info">
                    <span className="filmwave-song-title">{effect.name}</span>
                    <span className="filmwave-song-artist">{effect.category}</span>
                  </div>
                  <PlaceholderWaveform variation={index} />
                  <div className={`filmwave-song-key-bpm filmwave-song-meta ${layerStyles.loopMeta}`}>
                    <span className="filmwave-song-key">{effect.format}</span>
                  </div>
                  <span className={`filmwave-song-duration ${layerStyles.barCount}`}>{effect.duration}</span>
                  <div className="filmwave-song-actions">
                    <SongActionButton label="Add sound effect" title="Sound effect audio not yet available" disabled>
                      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} strokeLinecap="round" />
                      </svg>
                    </SongActionButton>
                  </div>
                </article>
              ))}
            </MusicListShell>
          </div>
        </section>
      </section>
    </main>
  );
}
