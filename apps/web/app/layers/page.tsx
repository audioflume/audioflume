"use client";

import { useEffect, useRef, useState } from "react";
import CheckMarkIcon from "@/components/icons/CheckMarkIcon";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import Footer from "@/components/Footer";
import discoverStyles from "../discover3/Discover3.module.css";
import { previewLayerPacks } from "./previewLayerPacks";
import "../music/music-library-redesign.css";
import styles from "./Layers.module.css";

const filterGroups = [
  { id: "instrument", label: "Instruments", options: [...new Set(previewLayerPacks.flatMap((pack) => pack.loops.map((loop) => loop.instrument)))].sort() },
  { id: "genre", label: "Genres", options: [...new Set(previewLayerPacks.flatMap((pack) => pack.genres))].sort() },
  { id: "key", label: "Key", options: [...new Set(previewLayerPacks.map((pack) => pack.key))].sort() },
  { id: "bpm", label: "BPM", options: [...new Set(previewLayerPacks.map((pack) => pack.bpm))].sort((a, b) => a - b).map(String) },
] as const;

type FilterId = typeof filterGroups[number]["id"];

export default function LayersPage() {
  const [selectedId, setSelectedId] = useState(previewLayerPacks[0].id);
  const [search, setSearch] = useState("");
  const [openFilter, setOpenFilter] = useState<FilterId | null>(null);
  const [filters, setFilters] = useState<Record<FilterId, string[]>>({ instrument: [], genre: [], key: [], bpm: [] });
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openFilter) return;
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !filterRef.current?.contains(event.target)) setOpenFilter(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        filterRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
        setOpenFilter(null);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openFilter]);

  function toggleFilter(id: FilterId, value: string) {
    setFilters((current) => ({
      ...current,
      [id]: current[id].includes(value) ? current[id].filter((item) => item !== value) : [...current[id], value],
    }));
  }

  const query = search.trim().toLowerCase();
  const visiblePacks = previewLayerPacks.filter((pack) =>
    (!query || [pack.name, pack.description, pack.key, String(pack.bpm), ...pack.loops.flatMap((loop) => [loop.name, loop.instrument])]
      .some((value) => value.toLowerCase().includes(query))) &&
    (!filters.genre.length || pack.genres.some((genre) => filters.genre.includes(genre))) &&
    (!filters.key.length || filters.key.includes(pack.key)) &&
    (!filters.bpm.length || filters.bpm.includes(String(pack.bpm))) &&
    (!filters.instrument.length || pack.loops.some((loop) => filters.instrument.includes(loop.instrument)))
  );
  const selectedPack = visiblePacks.find((pack) => pack.id === selectedId) ?? visiblePacks[0];

  return (
    <main className={styles.page}>
      <div className={`audioflume-music-page-searchbar is-filters-open ${styles.searchbar}`}>
        <span className={`audioflume-home-reference-searchbar-filters ${styles.searchLabel}`}>
          <span className="audioflume-music-filter-button-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 3 22 8.5 12 14 2 8.5 12 3Z M2 12.5 12 18 22 12.5 M2 16.5 12 22 22 16.5" strokeLinejoin="round" />
            </svg>
          </span>
          <span>Layer packs</span>
        </span>
        <GlobalMusicSearchField
          variant="standard"
          value={search}
          onChange={setSearch}
          onClear={() => setSearch("")}
          placeholder="Search layers by pack, instrument, tempo or key"
        />
      </div>

      <div className={styles.layout}>
        <aside className={styles.packs} aria-label="Layer packs">
          {visiblePacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              className={`${discoverStyles.artistCard} ${styles.packButton}`}
              data-active={selectedPack?.id === pack.id}
              aria-pressed={selectedPack?.id === pack.id}
              onClick={() => setSelectedId(pack.id)}
            >
              <img className={discoverStyles.artistImage} src={pack.artwork} alt="" />
              <span className={styles.packShade} />
              <span className={styles.packCopy}>
                <strong>{pack.name}</strong>
              </span>
            </button>
          ))}
          {!visiblePacks.length && <p className={styles.empty}>No packs found.</p>}
        </aside>

        <section className={styles.content} aria-label="Selected layer pack">
          <div className={styles.filterRow} ref={filterRef} aria-label="Layer filters">
            {filterGroups.map((group) => (
              <div className={styles.filterItem} key={group.id}>
                <button
                  type="button"
                  className={`filmwave-web-discovery-pill ${styles.filterPill}`}
                  aria-expanded={openFilter === group.id}
                  aria-controls={`layers-filter-${group.id}`}
                  data-active={filters[group.id].length > 0}
                  onClick={() => setOpenFilter((current) => current === group.id ? null : group.id)}
                >
                  {group.label}{filters[group.id].length > 0 ? ` (${filters[group.id].length})` : ""}
                  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                    <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
                  </svg>
                </button>
                {openFilter === group.id && (
                  <div id={`layers-filter-${group.id}`} className={styles.filterMenu} role="group" aria-label={group.label}>
                    {group.options.map((option) => (
                      <button key={option} type="button" aria-pressed={filters[group.id].includes(option)} onClick={() => toggleFilter(group.id, option)}>
                        <span>{option}</span>
                        {filters[group.id].includes(option) && <CheckMarkIcon />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          {selectedPack ? (
            <>
              {selectedPack.loops.filter((loop) => !filters.instrument.length || filters.instrument.includes(loop.instrument)).map((loop) => (
                <div className={styles.loopRow} key={loop.id}>
                  <div className={styles.loopCover}>
                    <img className={discoverStyles.artistImage} src={selectedPack.artwork} alt="" />
                  </div>
                  <div className={styles.loopInfo}>
                    <strong>{loop.name}</strong>
                    <small>{loop.instrument}</small>
                  </div>
                  <span className={styles.loopMeta}>{selectedPack.bpm} BPM · {selectedPack.key}</span>
                  <span className={styles.pending}>{loop.bars} bars</span>
                </div>
              ))}
            </>
          ) : (
            <p className={styles.empty}>Try another search to find a layer pack.</p>
          )}
          <Footer pageGutter={false} showTopBorder={false} />
        </section>
      </div>
    </main>
  );
}
