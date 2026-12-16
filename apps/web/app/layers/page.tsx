"use client";

import { useState } from "react";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import Footer from "@/components/Footer";
import discoverStyles from "../discover3/Discover3.module.css";
import { previewLayerPacks } from "./previewLayerPacks";
import "../music/music-library-redesign.css";
import styles from "./Layers.module.css";

export default function LayersPage() {
  const [selectedId, setSelectedId] = useState(previewLayerPacks[0].id);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visiblePacks = previewLayerPacks.filter((pack) =>
    !query || [pack.name, pack.description, pack.key, String(pack.bpm), ...pack.loops.flatMap((loop) => [loop.name, loop.instrument])]
      .some((value) => value.toLowerCase().includes(query))
  );
  const selectedPack = visiblePacks.find((pack) => pack.id === selectedId) ?? visiblePacks[0];

  return (
    <main className={styles.page}>
      <div className={`audioflume-music-page-searchbar is-filters-open ${styles.searchbar}`}>
        <span className={`audioflume-home-reference-searchbar-filters ${styles.searchLabel}`}>Layer packs</span>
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
          {selectedPack ? (
            <>
              {selectedPack.loops.map((loop, index) => (
                <div className={styles.loopRow} key={loop.id}>
                  <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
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
        </section>
      </div>
      <Footer />
    </main>
  );
}
