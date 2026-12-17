"use client";

import { useState } from "react";
import { MusicListShell, SongActionButton } from "@filmwave/shared";
import DropdownShell from "@/components/DropdownShell";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import Footer from "@/components/Footer";
import discoverStyles from "../discover3/Discover3.module.css";
import GridViewIcon from "@/components/icons/GridViewIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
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
  const [view, setView] = useState<"packs" | "layers">("packs");
  const [addedLayers, setAddedLayers] = useState<string[]>([]);
  const [mixerCollapsed, setMixerCollapsed] = useState(false);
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
  const mixerPack = previewLayerPacks.find((pack) => pack.loops.some((loop) => addedLayers.includes(loop.id)));
  const activeLayers = mixerPack ? addedLayers.flatMap((id) => {
    const loop = mixerPack.loops.find((item) => item.id === id);
    return loop ? [loop] : [];
  }) : [];

  function toggleLayer(id: string, packId: string) {
    setAddedLayers((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      const pack = previewLayerPacks.find((item) => item.id === packId);
      if (!pack) return current;
      const compatibleLayers = current.filter((item) => pack.loops.some((loop) => loop.id === item));
      return [...compatibleLayers, id];
    });
  }

  return (
    <main className={styles.page}>
      <div className={`audioflume-music-page-searchbar ${styles.searchbar}`}>
        <GlobalMusicSearchField
          variant="standard"
          value={search}
          onChange={setSearch}
          onClear={() => setSearch("")}
          placeholder="Search layers by pack, instrument, tempo or key"
        />
      </div>

      <div className={styles.layout} data-mixer-open={Boolean(mixerPack)} data-mixer-collapsed={mixerCollapsed}>
        <section className={styles.content} aria-label={view === "packs" ? "Layer packs" : "Selected layer pack"}>
          <div className={styles.viewSwitch} role="group" aria-label="Layers view">
            <button
              type="button"
              className={styles.viewButton}
              aria-label="Layers"
              aria-pressed={view === "layers"}
              title="Layers"
              onClick={() => setView("layers")}
            >
              <span className={styles.viewIcon} aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                  <path d="M12 3 22 8.5 12 14 2 8.5 12 3Z M2 12.5 12 18 22 12.5 M2 16.5 12 22 22 16.5" strokeLinejoin="round" />
                </svg>
              </span>
              <span>Layers</span>
            </button>
            <button
              type="button"
              className={styles.viewButton}
              aria-label="Packs"
              aria-pressed={view === "packs"}
              title="Packs"
              onClick={() => setView("packs")}
            >
              <span className={styles.viewIcon} aria-hidden="true">
                <GridViewIcon size={17} />
              </span>
              <span>Packs</span>
            </button>
          </div>
          <div className={styles.filterRow} data-view={view} aria-label="Layer filters">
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
          {view === "packs" ? (
            visiblePacks.length ? (
              <div className={styles.packs}>
                {visiblePacks.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    className={styles.packButton}
                    onClick={() => {
                      setSelectedId(pack.id);
                      setView("layers");
                    }}
                  >
                    <span className={`${discoverStyles.artistCard} ${styles.packArtwork}`}>
                      <img className={discoverStyles.artistImage} src={pack.artwork} alt="" />
                    </span>
                    <span className={styles.packCopy}>
                      <strong>{pack.name}</strong>
                      <span>{pack.genres.join(", ")}</span>
                      <span>{pack.key} · {pack.bpm} BPM · {pack.loops.length} layers</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.empty}>No packs found.</p>
            )
          ) : selectedPack ? (
            <div className={`audioflume-discover-music-rows audioflume-home-reference-new-songs ${styles.loopList}`}>
              <MusicListShell title={selectedPack.name}>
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
                        {added ? (
                          <button
                            type="button"
                            className={styles.selectedLayerAction}
                            aria-label="Remove layer"
                            title="Remove layer"
                            aria-pressed="true"
                            onClick={() => toggleLayer(loop.id, selectedPack.id)}
                          >
                            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
                            </svg>
                          </button>
                        ) : (
                          <SongActionButton
                            label="Add layer"
                            title={mixerPack && mixerPack.id !== selectedPack.id ? "Start a mix with this pack" : "Add layer"}
                            aria-pressed={false}
                            onClick={() => toggleLayer(loop.id, selectedPack.id)}
                          >
                            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth={1.8} style={{ strokeWidth: 1.8 }} strokeLinecap="round" />
                            </svg>
                          </SongActionButton>
                        )}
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
        {mixerPack && (
          <aside className={styles.mixerRail} aria-label="Layers player">
            <div className={styles.mixer} data-collapsed={mixerCollapsed}>
              <button
                type="button"
                className={styles.mixerCollapse}
                aria-label={mixerCollapsed ? "Expand mixer" : "Collapse mixer"}
                title={mixerCollapsed ? "Expand mixer" : "Collapse mixer"}
                aria-expanded={!mixerCollapsed}
                aria-controls="layers-mixer-slots"
                onClick={() => setMixerCollapsed((current) => !current)}
              >
                <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                  <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
                </svg>
              </button>
              <div className={styles.mixerHeader}>
                <img className={styles.mixerHeaderArtwork} src={mixerPack.artwork} alt="" />
                <span className={styles.mixerHeading}>Mix</span>
                <button type="button" className="discover-artist-feature-play-button" aria-label="Playback unavailable" title="Audio not yet available" disabled>
                  <span className="discover-artist-play-badge" aria-hidden="true">
                    <PlayIconSmall size={18} />
                  </span>
                </button>
              </div>
              <div className={styles.mixerSlots} id="layers-mixer-slots">
                {activeLayers.map((loop) => (
                  <div className={styles.mixerSlot} data-instrument={loop.instrument} key={loop.id}>
                    <img className={styles.slotArtwork} src={mixerPack.artwork} alt={mixerCollapsed ? loop.name : ""} title={mixerCollapsed ? loop.name : undefined} />
                    <div className={styles.slotBlock}>
                      <div className={styles.slotCopy}>
                        <span>{loop.name}</span>
                        <small>{loop.instrument}</small>
                      </div>
                      <button type="button" className={styles.slotRemove} aria-label={`Remove ${loop.name}`} title={`Remove ${loop.name}`} onClick={() => toggleLayer(loop.id, mixerPack.id)}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="1.8" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
                {activeLayers.length < mixerPack.loops.length && (
                  <div className={styles.emptySlot}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                    <span>Select another layer</span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
