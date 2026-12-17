"use client";

import { MusicListShell, SongCardWaveform } from "@filmwave/shared";
import { useMemo, useState } from "react";
import DropdownShell from "@/components/DropdownShell";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import Footer from "@/components/Footer";
import discoverStyles from "../discover3/Discover3.module.css";
import GridViewIcon from "@/components/icons/GridViewIcon";
import CheckIcon from "@/components/icons/CheckIcon";
import PlusIcon from "@/components/icons/PlusIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import { previewLayerPacks } from "./previewLayerPacks";
import "../home-page.css";
import "../web-music-song-cards.css";
import "../music/music-library-redesign.css";
import styles from "./Layers.module.css";

const filterGroups = [
  { id: "instrument", label: "Instruments", options: [...new Set(previewLayerPacks.flatMap((pack) => pack.loops.map((loop) => loop.instrument)))].sort() },
  { id: "genre", label: "Genres", options: [...new Set(previewLayerPacks.flatMap((pack) => pack.genres))].sort() },
  { id: "key", label: "Key", options: [...new Set(previewLayerPacks.map((pack) => pack.key))].sort() },
  { id: "bpm", label: "BPM", options: [...new Set(previewLayerPacks.map((pack) => pack.bpm))].sort((a, b) => a - b).map(String) },
] as const;

type FilterId = typeof filterGroups[number]["id"];

const PREVIEW_WAVEFORM_OPTIONS = { barWidth: 1, barGap: 1.5 };

function LayerPreviewWaveform({ variation }: { variation: number }) {
  const peaks = useMemo(() => Array.from({ length: 240 }, (_, index) => {
    const noise = Math.sin((index + 1) * 12.9898 + variation * 78.233) * 43758.5453;
    const peak = 0.1 + 0.9 * (noise - Math.floor(noise));
    const dynamics = 0.65 + 0.35 * Math.sin(index * 0.13 + variation);
    return peak * dynamics;
  }), [variation]);

  return (
    <div className={`filmwave-song-wave-wrap ${styles.previewWaveform}`} aria-hidden="true">
      <div className="filmwave-song-wave">
        <SongCardWaveform peaks={peaks} progress={0} options={PREVIEW_WAVEFORM_OPTIONS} />
      </div>
    </div>
  );
}

export default function LayersPage() {
  const [selectedId, setSelectedId] = useState(previewLayerPacks[0].id);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"packs" | "layers">("layers");
  const [mixes, setMixes] = useState<Record<string, string[]>>({});
  const [layerLevels, setLayerLevels] = useState<Record<string, number>>({});
  const [masterVolume, setMasterVolume] = useState(100);
  const [showLevels, setShowLevels] = useState(false);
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
  const selectedLayers = selectedPack ? mixes[selectedPack.id] ?? [] : [];
  const arrangements = selectedPack ? [
    ...selectedPack.arrangements,
    { name: "Full arrangement", layerIds: selectedPack.loops.map((loop) => loop.id) },
  ] : [];
  const currentPack = view === "layers" ? selectedPack : previewLayerPacks.find((pack) => pack.id === selectedId);
  const activeLayers = currentPack ? mixes[currentPack.id] ?? [] : [];
  const mixerPack = activeLayers.length > 0 ? currentPack : undefined;

  function toggleLayer(id: string, packId: string) {
    setSelectedId(packId);
    setMixes((current) => {
      const layers = current[packId] ?? [];
      return {
        ...current,
        [packId]: layers.includes(id) ? layers.filter((item) => item !== id) : [...layers, id],
      };
    });
  }

  function applyArrangement(packId: string, layerIds: readonly string[]) {
    setSelectedId(packId);
    setMixes((current) => ({ ...current, [packId]: [...layerIds] }));
  }

  return (
    <main className={styles.page} data-mixer-open={Boolean(mixerPack)}>
      <div className={`audioflume-music-page-searchbar ${styles.searchbar}`}>
        <GlobalMusicSearchField
          variant="standard"
          className={styles.searchField}
          value={search}
          onChange={setSearch}
          onClear={() => setSearch("")}
          placeholder="Search layers by pack, instrument, tempo or key"
        />
      </div>

      <div className={styles.layout}>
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
                      <span className={styles.packDetails}>
                        <span className={styles.packDetailPill}>{pack.key}</span>
                        <span className={styles.packDetailPill}>{pack.bpm} BPM</span>
                        <span className={styles.packDetailPill}>{pack.loops.length} {pack.loops.length === 1 ? "layer" : "layers"}</span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.empty}>No packs found.</p>
            )
          ) : selectedPack ? (
            <div className={styles.layersWorkspace}>
              <aside className={styles.packSidebar} aria-label="Layer packs">
                {visiblePacks.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    className={`${styles.sidebarPack} ${discoverStyles.artistCard}`}
                    aria-pressed={selectedPack.id === pack.id}
                    onClick={() => setSelectedId(pack.id)}
                  >
                    <img className={discoverStyles.artistImage} src={pack.artwork} alt="" />
                    <span className={styles.sidebarPackName}>{pack.name}</span>
                  </button>
                ))}
              </aside>
              <div className={styles.mixWorkspace}>
                <header className={styles.packHeader}>
                  <img className={styles.mixArtwork} src={selectedPack.artwork} alt="" />
                  <div className={styles.mixIntro}>
                    <h1 className={styles.mixTitle}>{selectedPack.name}</h1>
                    <span className={styles.mixDetails}>{selectedPack.bpm} BPM · {selectedPack.key}</span>
                    <div className={styles.arrangements} role="group" aria-label="Mix arrangements">
                      {arrangements.map((arrangement) => {
                        const active = selectedLayers.length === arrangement.layerIds.length &&
                          arrangement.layerIds.every((id) => selectedLayers.includes(id));
                        return (
                          <button
                            key={arrangement.name}
                            type="button"
                            className={styles.arrangementButton}
                            aria-pressed={active}
                            onClick={() => applyArrangement(selectedPack.id, arrangement.layerIds)}
                          >
                            {arrangement.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </header>
                <div className={styles.mixListHeader}>
                  <span>{selectedLayers.length} {selectedLayers.length === 1 ? "active layer" : "active layers"}</span>
                  <button type="button" className={styles.levelsToggle} aria-expanded={showLevels} onClick={() => setShowLevels((current) => !current)}>
                    Layer levels
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                      <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
                    </svg>
                  </button>
                </div>
                <div className={`audioflume-home-reference-new-songs audioflume-discover-music-rows ${styles.loopList}`}>
                  <MusicListShell title={null}>
                    {selectedPack.loops.filter((loop) => !filters.instrument.length || filters.instrument.includes(loop.instrument)).map((loop) => {
                      const enabled = selectedLayers.includes(loop.id);
                      const level = layerLevels[loop.id] ?? 100;
                      return (
                        <article className={`filmwave-song-card is-music-layout ${styles.loopRow}${enabled ? ` ${styles.activeLayerRow}` : ""}`} key={loop.id}>
                          <div className="filmwave-song-cover">
                            <img src={selectedPack.artwork} alt="" />
                          </div>
                          <div className="filmwave-song-info">
                            <span className="filmwave-song-title">{loop.name}</span>
                            <span className="filmwave-song-artist">{loop.instrument}</span>
                          </div>
                          <LayerPreviewWaveform variation={selectedPack.loops.indexOf(loop)} />
                          {showLevels && (
                            <label className={styles.layerLevel}>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={level}
                                aria-label={`${loop.name} volume`}
                                disabled={!enabled}
                                onChange={(event) => setLayerLevels((current) => ({ ...current, [loop.id]: Number(event.target.value) }))}
                              />
                              <span>{level}%</span>
                            </label>
                          )}
                          <span className={`filmwave-song-duration ${styles.barCount}`}>{loop.bars} bars</span>
                          <div className="filmwave-song-actions">
                            <button
                              type="button"
                              className={styles.mixLayerToggle}
                              aria-label={`${enabled ? "Disable" : "Enable"} ${loop.name}`}
                              title={enabled ? "Disable layer" : "Enable layer"}
                              aria-pressed={enabled}
                              onClick={() => toggleLayer(loop.id, selectedPack.id)}
                            >
                              {enabled ? <CheckIcon size={17} strokeWidth={2} strokeLinecap="butt" /> : <PlusIcon size={17} strokeWidth={1.8} />}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </MusicListShell>
                </div>
              </div>
            </div>
          ) : (
            <p className={styles.empty}>Try another search to find a layer pack.</p>
          )}
          <Footer pageGutter={false} showTopBorder={false} />
        </section>
      </div>
      {mixerPack && (
        <section className={styles.mixer} aria-label="Layers player">
          <div className={styles.mixPlayerInfo}>
            <img src={mixerPack.artwork} alt="" />
            <div className={styles.mixPlayerCopy}>
              <span>{mixerPack.name}</span>
              <small>{activeLayers.length} {activeLayers.length === 1 ? "layer" : "layers"} · {mixerPack.bpm} BPM · {mixerPack.key}</small>
            </div>
          </div>
          <div className={`filmwave-player-controls ${styles.mixerHeader}`}>
            <button type="button" className={styles.mixerPlay} aria-label="Playback unavailable" title="Audio not yet available" disabled>
              <PlayIconSmall size={20} />
            </button>
          </div>
          <label className={styles.masterLevel}>
            <span>Volume</span>
            <input type="range" min={0} max={100} value={masterVolume} aria-label="Mix volume" onChange={(event) => setMasterVolume(Number(event.target.value))} />
          </label>
          <div className={styles.mixActions}>
            <button type="button" className={styles.mixSave} title="Mix saving is not yet available" disabled>Save mix</button>
            <button type="button" className={styles.mixDownload} title="Audio downloads are not yet available" disabled>Download</button>
          </div>
        </section>
      )}
    </main>
  );
}
