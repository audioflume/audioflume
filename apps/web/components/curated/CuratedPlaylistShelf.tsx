"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import SectionTitle from "@/components/SectionTitle";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import ShelfIndicatorNavigation from "@/components/ShelfIndicatorNavigation";
import type { CuratedPlaylist } from "@/lib/curatedPlaylists";
import CuratedPlaylistBookmarkButton from "./CuratedPlaylistBookmarkButton";
import CuratedPlaylistPlayButton from "./CuratedPlaylistPlayButton";
import PlaylistCardShell from "@/components/playlists/PlaylistCardShell";
import { cardWaveformStyles } from "@/components/playlists/CardPlayingWaveform";
import skeletonStyles from "@/components/FrontendSkeleton.module.css";
import cardStyles from "./CuratedPlaylistCard.module.css";
import shelfStyles from "./CuratedPlaylistShelf.module.css";

export type CuratedPlaylistCardItem = Pick<
  CuratedPlaylist,
  | "id"
  | "name"
  | "kicker"
  | "cover_image_url"
  | "song_count"
> & {
  href?: string;
};

type CuratedPlaylistShelfProps = {
  title: string;
  description?: string;
  playlists: CuratedPlaylistCardItem[];
  viewAllHref?: string;
  viewAllLabel?: string;
  className?: string;
  cardVariant?: "default" | "home" | "curatedPage";
};

const FALLBACK_GRADIENTS = [
  "linear-gradient(135deg,#372f4f 0%,#111111 48%,#75649a 100%)",
  "linear-gradient(135deg,#1f3d3a 0%,#111111 52%,#4d8c7b 100%)",
  "linear-gradient(135deg,#4f3529 0%,#111111 50%,#b66c45 100%)",
  "linear-gradient(135deg,#25364f 0%,#111111 52%,#6287c4 100%)",
  "linear-gradient(135deg,#45233d 0%,#111111 52%,#b75d91 100%)",
];

function formatSongCount(count?: number) {
  const safeCount = Number(count || 0);
  return `${safeCount} track${safeCount === 1 ? "" : "s"}`;
}

export function CuratedPlaylistCard({
  playlist,
  index,
  variant = "default",
  discoverPlaybackIcon = true,
  rectangularMedia = false,
  featureArtworkUrl,
}: {
  playlist: CuratedPlaylistCardItem;
  index: number;
  variant?: "default" | "home" | "curatedPage" | "editorial";
  discoverPlaybackIcon?: boolean;
  rectangularMedia?: boolean;
  featureArtworkUrl?: string | null;
}) {
  const href = playlist.href || `/curated-playlists/${playlist.id}`;
  const fallbackGradient =
    FALLBACK_GRADIENTS[index % FALLBACK_GRADIENTS.length];

  const isHomeVariant = variant === "home";
  const isCuratedPageVariant = variant === "curatedPage";
  const isEditorialVariant = variant === "editorial";
  const usesPreview = isCuratedPageVariant || isEditorialVariant;
  const usesHomeLayout = isHomeVariant || usesPreview;
  const artworkUrl = isEditorialVariant ? featureArtworkUrl || playlist.cover_image_url : playlist.cover_image_url;

  return (
    <div className={cardStyles.shell}>
      <PlaylistCardShell
        href={href}
        className={`${cardStyles.card}${usesHomeLayout ? ` ${cardStyles.homeCard}` : ""}${usesPreview ? ` ${cardWaveformStyles.cardHost}` : ""}`}
        mediaClassName={`${cardStyles.image}${isHomeVariant ? ` ${cardStyles.homeImage}` : ""}${isEditorialVariant ? ` ${cardStyles.editorialImage}` : ""}`}
        squareMedia={isCuratedPageVariant && !rectangularMedia}
        mediaDataAttribute="data-curated-playlist-image"
        mediaStyle={{
          background: artworkUrl
            ? "var(--media-overlay-solid)"
            : fallbackGradient,
        }}
        media={
          <>
            {artworkUrl && (
              <Image
                src={artworkUrl}
                alt={playlist.name}
                fill
                sizes={isEditorialVariant ? "(min-width: 760px) 60vw, 100vw" : "(min-width: 1280px) 420px, (min-width: 900px) 32vw, (min-width: 560px) 48vw, 100vw"}
                className={cardStyles.media}
                unoptimized
              />
            )}

            {isHomeVariant || isEditorialVariant ? (
              <>
                <span className={cardStyles.homeShade} />
                {isEditorialVariant ? (
                  <div className={cardStyles.editorialCopy}>
                    <h3>{playlist.name}</h3>
                    <span>{formatSongCount(playlist.song_count)}</span>
                  </div>
                ) : <strong className={cardStyles.homeTitle}>{playlist.name}</strong>}
              </>
            ) : null}
          </>
        }
        overlays={
          <>
            <CuratedPlaylistBookmarkButton
              playlist={playlist}
              className={`${cardStyles.bookmarkButton}${usesHomeLayout ? ` ${cardStyles.homeBookmarkButton}` : ""}`}
            />
            <CuratedPlaylistPlayButton
              playlistId={playlist.id}
              playlistName={playlist.name}
              previewEnabled={usesPreview}
              discoverPlaybackIcon={discoverPlaybackIcon}
              className={`${cardStyles.playButton}${usesHomeLayout ? ` ${cardStyles.homePlayButton}` : ""}${usesPreview ? ` ${cardStyles.curatedPagePlayButton}` : ""}`}
            />
          </>
        }
        details={
          !isHomeVariant && !isEditorialVariant ? (
            <Link href={href} className={cardStyles.details} aria-label={`View playlist ${playlist.name}`}>
              <div className={cardStyles.copy}>
                <h3>{playlist.name}</h3>
                <p>{formatSongCount(playlist.song_count)}</p>
              </div>
              <span className={cardStyles.viewPlaylist}>
                <ArrowUpRightIcon size={17} strokeWidth={1.5} />
              </span>
            </Link>
          ) : null
        }
      />
    </div>
  );
}

export function CuratedPlaylistCardSkeleton({ squareMedia = true }: { squareMedia?: boolean } = {}) {
  return (
    <div className={cardStyles.shell} aria-hidden="true">
      <PlaylistCardShell className={`${cardStyles.card} ${cardStyles.homeCard}`} squareMedia={squareMedia}
        mediaClassName={cardStyles.image} media={<span className={`${skeletonStyles.block} ${skeletonStyles.cover}`} />}
        details={<div className={cardStyles.details}><div className={cardStyles.copy}><h3><span className={skeletonStyles.block}>Playlist name</span></h3><p><span className={skeletonStyles.block}>12 tracks</span></p></div></div>}
      />
    </div>
  );
}

export default function CuratedPlaylistShelf({
  title,
  playlists,
  viewAllHref,
  viewAllLabel = "View playlists",
  className = "mt-12",
  cardVariant = "default",
}: CuratedPlaylistShelfProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  function getCardStep(scroller: HTMLDivElement) {
    const cards = Array.from(
      scroller.children,
    ).filter((child): child is HTMLElement => child instanceof HTMLElement);

    if (cards.length < 2) return 0;

    return cards[1].offsetLeft - cards[0].offsetLeft;
  }

  function getVisibleCardCount(scroller: HTMLDivElement) {
    const cards = Array.from(
      scroller.children,
    ).filter((child): child is HTMLElement => child instanceof HTMLElement);

    if (cards.length < 2) return 1;

    const step = cards[1].offsetLeft - cards[0].offsetLeft;
    const cardWidth = cards[0].getBoundingClientRect().width;
    const gap = Math.max(0, step - cardWidth);
    const styles = window.getComputedStyle(scroller);
    const paddingLeft = Number.parseFloat(styles.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(styles.paddingRight) || 0;
    const contentWidth =
      scroller.clientWidth - paddingLeft - paddingRight;

    return Math.max(
      1,
      Math.round((contentWidth + gap) / step),
    );
  }

  function scrollPlaylists(direction: "prev" | "next") {
    const scroller = scrollerRef.current;

    if (!scroller) return;

    const step = getCardStep(scroller);
    if (!step) return;

    const currentIndex = Math.round(scroller.scrollLeft / step);
    const visibleCardCount = getVisibleCardCount(scroller);
    const nextIndex =
      currentIndex +
      (direction === "next" ? visibleCardCount : -visibleCardCount);
    const maxScrollLeft = scroller.scrollWidth - scroller.clientWidth;
    const target = Math.max(
      0,
      Math.min(nextIndex * step, maxScrollLeft),
    );

    scroller.scrollTo({
      left: target,
      behavior: "smooth",
    });
  }

  if (!playlists.length) return null;

  return (
    <div className={className}>
      <section className={`${shelfStyles.shelf}${cardVariant === "curatedPage" ? ` ${shelfStyles.curatedPage}` : ""}`}>
        <div
          className={`${shelfStyles.heading}${viewAllHref ? " discover-section-header" : ""}`}
        >
          <div className="min-w-0">
            <SectionTitle variant="small">{title}</SectionTitle>
          </div>

          <span className={shelfStyles.playlistCount}>
            {playlists.length} {playlists.length === 1 ? "playlist" : "playlists"}
          </span>
        </div>

        <div
          className={`group/playlist-shelf relative ${shelfStyles.viewport}`}
        >
          <div
            ref={scrollerRef}
            className={`flex overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${shelfStyles.scroller}`}
          >
            {playlists.map((playlist, index) => (
              <CuratedPlaylistCard
                key={playlist.id}
                playlist={playlist}
                index={index}
                variant={cardVariant}
                rectangularMedia={cardVariant === "curatedPage"}
              />
            ))}

            {viewAllHref && (
              <div className={shelfStyles.portalShell}>
                <Link href={viewAllHref} className={shelfStyles.portalCard}>
                  <span className={shelfStyles.portalLabel}>{viewAllLabel}</span>
                  <span className={shelfStyles.portalArrow} aria-hidden="true">
                    <ArrowUpRightIcon />
                  </span>
                </Link>
              </div>
            )}
          </div>
        <ShelfIndicatorNavigation
          label={title}
          scrollerRef={scrollerRef}
          itemCount={playlists.length + (viewAllHref ? 1 : 0)}
          onPrev={() => scrollPlaylists("prev")}
          onNext={() => scrollPlaylists("next")}
        />
        </div>
      </section>
    </div>
  );
}
