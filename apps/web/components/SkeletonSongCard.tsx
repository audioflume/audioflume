"use client";

import { SongCardShell } from "@filmwave/shared";
import styles from "./FrontendSkeleton.module.css";

export default function SkeletonSongList({ count = 8, musicLayout = false, showWideMusicMeta = false, showDivider = true, animated = true }: { count?: number; musicLayout?: boolean; showWideMusicMeta?: boolean; showDivider?: boolean; animated?: boolean }) {
  const blockStyle = animated ? styles.block : styles.staticBlock;
  const block = (className: string) => <span className={`${blockStyle} ${className}`} />;
  return (
    <div role="status" aria-label="Loading songs">
      <div inert aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <SongCardShell key={index}
            className="group w-full scroll-mt-48 scroll-mb-40 transition-colors"
            musicLayout={musicLayout}
            showDivider={showDivider}
            coverLabel=""
            cover={block(styles.cover)}
            playOverlay={null}
            title={block(styles.title)}
            artist={block(styles.artist)}
            genre={musicLayout ? block(styles.genre) : null}
            waveform={block(styles.waveform)}
            duration={block(styles.duration)}
            keyMeta={showWideMusicMeta ? block(styles.duration) : null}
            bpmMeta={showWideMusicMeta ? block(styles.duration) : null}
            actions={<>
              {musicLayout ? <>
                <span className="filmwave-song-action-button audioflume-music-song-similar">{block(styles.icon)}</span>
                <span className="filmwave-song-action-button">{block(styles.icon)}</span>
                <div className="audioflume-music-add-actions"><span className="filmwave-song-action-button">{block(styles.icon)}</span></div>
                <span className="audioflume-music-song-download inline-flex h-7 items-center gap-2 px-3"><span className={blockStyle}>Download</span></span>
              </> : <>
                <span className="filmwave-song-action-button">{block(styles.icon)}</span>
                <span className="filmwave-song-action-button">{block(styles.icon)}</span>
              </>}
              <span className={`ml-2 inline-flex h-7 items-center px-3 ${blockStyle}`}>License</span>
            </>}
          />
        ))}
      </div>
    </div>
  );
}
