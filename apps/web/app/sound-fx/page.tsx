"use client";

import { MusicListShell, SongActionButton, SongCardShell, SongCardWaveform } from "@filmwave/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import discoverStyles from "../discover3/Discover3.module.css";
import layerStyles from "../layers/Layers.module.css";
import { previewLayerPacks } from "../layers/previewLayerPacks";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import PlayIconSmall from "@/components/icons/PlayIconSmall";

import "@/components/curated/curated-browse-filters.css";
import "../home-page.css";
import "../web-music-song-cards.css";
import "../music/music-library-redesign.css";
import styles from "./SoundFx.module.css";

const SOUND_FX_FILTER_GROUPS = [
  { id: "environment", label: "Environments", options: ["Ambience", "Atmospheres", "Environmental", "Nature"] },
  { id: "designed", label: "Designed FX", options: ["Downlifters", "Glitches", "Hits", "Impacts", "Risers", "Sonic Accents", "Sound Design", "Stingers", "Transitions", "Whooshes"] },
  { id: "source", label: "Foley & Sources", options: ["Foley", "Human", "Interface", "Mechanical"] },
  { id: "tonal", label: "Tonal & Rhythmic", options: ["Drones", "Pulses", "Rhythmic Elements", "Tonal Textures"] },
  { id: "format", label: "Format", options: ["Loopable", "One-shot", "Sustained"] },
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
    <SongCardWaveform peaks={peaks} progress={0} options={PLACEHOLDER_WAVEFORM_OPTIONS} />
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

  const selectedCategories = SOUND_FX_FILTER_GROUPS
    .filter((group) => group.id !== "format")
    .flatMap((group) => filters[group.id] ?? []);
  const query = search.trim().toLowerCase();
  const visibleSoundEffects = previewSoundEffects.filter((effect) =>
    (!query || [effect.name, effect.category, effect.format].some((value) => value.toLowerCase().includes(query))) &&
    (!selectedCategories.length || selectedCategories.includes(effect.category)) &&
    (!filters.format?.length || filters.format.includes(effect.format))
  );

  return (
    <main className={`sound-fx-discover-top min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] ${styles.page}`}>
      <section className={styles.content}>
        <div className={styles.browserControls}>
          <GlobalMusicSearchField
            variant="standard"
            className={styles.searchField}
            value={search}
            onChange={setSearch}
            onClear={() => {
              setSearch("");
              router.push("/sound-fx");
            }}
            onSubmit={handleSubmit}
            placeholder="Search sound effects"
            ariaLabel="Search the sound effects library"
          />
          <div className={styles.filterTriggers} role="group" aria-label="Sound FX filters">
            {SOUND_FX_FILTER_GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                className={`filmwave-web-discovery-pill ${styles.filterTrigger}`}
                aria-expanded={openFilter === group.id}
                aria-controls={`sound-fx-filter-${group.id}`}
                data-active={(filters[group.id]?.length ?? 0) > 0}
                onClick={() => setOpenFilter((current) => current === group.id ? null : group.id)}
              >
                {group.label}{(filters[group.id]?.length ?? 0) > 0 ? ` (${(filters[group.id]?.length ?? 0)})` : ""}
                <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                  <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
                </svg>
              </button>
            ))}
          </div>
          {SOUND_FX_FILTER_GROUPS.map((group) => (
            <div
              key={group.id}
              id={`sound-fx-filter-${group.id}`}
              className={styles.filterOptions}
              role="group"
              aria-label={group.label}
              hidden={openFilter !== group.id}
            >
              {group.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`filmwave-web-discovery-pill ${styles.filterOption}`}
                  aria-pressed={(filters[group.id] ?? []).includes(option)}
                  onClick={() => toggleFilter(group.id, option)}
                >
                  {option}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className={styles.resultsSummary} aria-live="polite">{visibleSoundEffects.length} {visibleSoundEffects.length === 1 ? "sound effect" : "sound effects"}</div>

        <section className={`audioflume-home-reference-new-songs ${styles.songList}`} aria-label="Sound effect layout preview">
          <div className={`${discoverStyles.songRows} audioflume-discover-music-rows ${layerStyles.loopList}`}>
            <MusicListShell title={null}>
              {visibleSoundEffects.map((effect) => (
                <fieldset className={styles.previewCard} key={effect.id} disabled>
                  <SongCardShell
                    musicLayout
                    showDivider={false}
                    className="group w-full scroll-mt-48 scroll-mb-40 transition-colors"
                    coverLabel={`Play ${effect.name} (audio unavailable)`}
                    cover={<img src={effect.artwork} alt="" />}
                    playOverlay={<PlayIconSmall />}
                    title={effect.name}
                    artist={effect.category}
                    artistLink={effect.category}
                    genre={effect.format}
                    waveform={<PlaceholderWaveform variation={previewSoundEffects.indexOf(effect)} />}
                    duration={effect.duration}
                    actions={
                      <SongActionButton label="Add sound effect" title="Sound effect audio not yet available" disabled>
                        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} strokeLinecap="round" />
                        </svg>
                      </SongActionButton>
                    }
                  />
                </fieldset>
              ))}
              {visibleSoundEffects.length === 0 && (
                <p className={styles.empty}>No sound effects match your search or filters.</p>
              )}
            </MusicListShell>
          </div>
        </section>
      </section>
    </main>
  );
}
