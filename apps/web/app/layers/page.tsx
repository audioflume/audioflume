"use client";

import { useState } from "react";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import Footer from "@/components/Footer";
import discoverStyles from "../discover3/Discover3.module.css";
import { previewLayerPacks } from "./previewLayerPacks";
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
      <div className={styles.searchbar}>
        <span className={styles.searchLabel}>Layer packs</span>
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
                <small>{pack.bpm} BPM · {pack.key} · {pack.loops.length} layers</small>
              </span>
            </button>
          ))}
          {!visiblePacks.length && <p className={styles.empty}>No packs found.</p>}
        </aside>

        <section className={styles.content} aria-label="Selected layer pack">
          {selectedPack ? (
            <>
              <div className={styles.hero}>
                <img className={discoverStyles.artistImage} src={selectedPack.artwork} alt="" />
                <div className={styles.packShade} />
                <div className={styles.heroCopy}>
                  <h1>{selectedPack.name}</h1>
                  <p>{selectedPack.description}</p>
                  <div className={styles.meta}>
                    <span>{selectedPack.bpm} BPM</span>
                    <span>{selectedPack.key}</span>
                    <span>{selectedPack.loops.length} layers</span>
                  </div>
                </div>
              </div>
              <div className={styles.sectionHeader}>
                <h2>Layers</h2>
                <span>{selectedPack.loops.length} loops</span>
              </div>
              <p className={styles.notice}>Preview pack · All layers share the same tempo and key. Audio is not yet available.</p>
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
