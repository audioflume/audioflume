"use client";

import { useState } from "react";
import { MusicListShell, SongActionButton } from "@filmwave/shared";
import DropdownShell from "@/components/DropdownShell";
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
  const [addedLayers, setAddedLayers] = useState<string[]>([]);
  const [openFilter, setOpenFilter] = useState<FilterId | null>(null);
  const [filters, setFilters] = useState<Record<FilterId, string[]>>({ instrument: [], genre: [], key: [], bpm: [] });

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
          <div className={styles.filterRow} aria-label="Layer filters">
            {filterGroups.map((group) => (
              <DropdownShell
                key={group.id}
                open={openFilter === group.id}
                onOpenChange={(open) => setOpenFilter((current) => open ? group.id : current === group.id ? null : current)}
                placement="bottom-start"
                className={styles.filterMenu}
                elevateTrigger={false}
                trigger={({ open }) => (
                  <button
                    type="button"
                    className={`filmwave-web-discovery-pill ${styles.filterPill}`}
                    aria-expanded={open}
                    aria-controls={open ? `layers-filter-${group.id}` : undefined}
                    data-active={filters[group.id].length > 0}
                  >
                    {group.label}{filters[group.id].length > 0 ? ` (${filters[group.id].length})` : ""}
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                      <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
                    </svg>
                  </button>
                )}
              >
                <div id={`layers-filter-${group.id}`} className={styles.filterOptions} role="group" aria-label={group.label}>
                  {group.options.map((option) => {
                    const selected = filters[group.id].includes(option);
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
          {selectedPack ? (
            <div className={`audioflume-discover-music-rows audioflume-home-reference-new-songs ${styles.loopList}`}>
              <MusicListShell title={null}>
                {selectedPack.loops.filter((loop) => !filters.instrument.length || filters.instrument.includes(loop.instrument)).map((loop) => {
                  const added = addedLayers.includes(loop.id);
                  return (
                    <article className={`filmwave-song-card is-music-layout ${styles.loopRow}`} key={loop.id}>
                      <div className="filmwave-song-cover">
                        <img src={selectedPack.artwork} alt="" />
                      </div>
                      <div className="filmwave-song-info">
                        <span className="filmwave-song-title">{loop.name}</span>
                        <span className="filmwave-song-artist">{loop.instrument}</span>
                      </div>
                      <div className={`filmwave-song-key-bpm filmwave-song-meta ${styles.loopMeta}`}>
                        <span className="filmwave-song-key">{selectedPack.key}</span>
                        <span className="filmwave-song-bpm">{selectedPack.bpm} BPM</span>
                      </div>
                      <span className={`filmwave-song-duration ${styles.barCount}`}>{loop.bars} bars</span>
                      <div className="filmwave-song-actions">
                        <SongActionButton
                          label={added ? "Remove layer" : "Add layer"}
                          title={added ? "Remove layer" : "Add layer"}
                          aria-pressed={added}
                          onClick={() => setAddedLayers((current) => added ? current.filter((id) => id !== loop.id) : [...current, loop.id])}
                        >
                          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d={added ? "M4 12h16" : "M12 4v16M4 12h16"} stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} strokeLinecap="round" />
                          </svg>
                        </SongActionButton>
                      </div>
                    </article>
                  );
                })}
              </MusicListShell>
            </div>
          ) : (
            <p className={styles.empty}>Try another search to find a layer pack.</p>
          )}
          <Footer pageGutter={false} showTopBorder={false} />
        </section>
      </div>
    </main>
  );
}
