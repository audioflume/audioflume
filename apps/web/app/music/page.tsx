"use client";

import {
  BUILD_OPTIONS,
  EDIT_POINT_FILTER_OPTIONS,
  filterMusicLibrarySongs,
  GENRE_OPTIONS,
  getMusicSongIdentityValues,
  getMusicSongStableId,
  getPlaylistSongIdsFromResponse,
  INSTRUMENT_OPTIONS,
  isCoreEditPointType,
  MOOD_OPTIONS,
  MUSIC_FILTER_STORAGE_KEY_PREFIX,
  MusicFilterPanel,
  MusicListShell,
  MusicQuickChip,
  MusicQuickChips,
  MusicLibraryEmptyState,
  QUICK_FILTERS,
  REGION_OPTIONS,
  songMatchesEditPointFilter,
  VOCALS_OPTIONS,
} from "@filmwave/shared";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useAccountSession } from "@/context/AccountSessionContext";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

import {
  getReferenceSearchMatchSongIds,
  takeReferenceSearchHandoff,
} from "@/lib/referenceSearchHandoff";
import type { BpmFilterValue, KeyFilterValue, Song } from "@/lib/types";

import { useFilterPersistence } from "@/hooks/useFilterPersistence";
import { usePlaylists } from "@/hooks/usePlaylists";
import { useSongs } from "@/hooks/useSongs";

import { usePlayer } from "@/context/PlayerContext";

import Footer from "@/components/Footer";
import { HomeHeroBanner } from "../HomeLandingContent";
import GlobalMusicSearchField from "@/components/GlobalMusicSearchField";
import ReferenceSearchModal from "@/components/ReferenceSearchModal";
import MusicFindSimilarButton from "./MusicFindSimilarButton";
import SongCard from "@/components/SongCard";
import PauseIcon from "@/components/icons/PauseIcon";
import PlayIconSmall from "@/components/icons/PlayIconSmall";
import WaveformIcon from "@/components/icons/WaveformIcon";
import XIcon from "@/components/icons/XIcon";
import { AudioflumeOriginalsLogo } from "@/components/LifetimeAccessCard";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import SlidingShelfShell from "@/components/SlidingShelfShell";

import "./music-library-redesign.css";

const INSTRUMENTAL_VOCAL_FILTER_OPTION = "Instrumental";
const LYRICAL_VOCAL_FILTER_OPTION = "Lyrical";
const VOCAL_FILTER_OPTIONS = [
  INSTRUMENTAL_VOCAL_FILTER_OPTION,
  LYRICAL_VOCAL_FILTER_OPTION,
  ...VOCALS_OPTIONS,
];
const LICENSE_FILTER_STORAGE_KEY = "filmwave-license-filter";
const LICENSE_FILTER_CHANGE_EVENT = "filmwave:license-filter-change";
const SIDE_FILTER_SECTION_CLEAR_EVENT = "filmwave:side-filter-section-clear";

function MusicFilterColumnSkeleton({ open }: { open: boolean }) {
  if (!open) return null;

  return (
    <div
      className="fw-filter-panel-wrap is-open audioflume-music-filter-skeleton-wrap"
      aria-hidden="true"
    >
      <div className="fw-filter-panel-reveal">
        <div className="fw-filter-panel">
          <div className="audioflume-music-filter-skeleton">
            {[
              "Licenses",
              "Scene",
              "Genre",
              "Artists",
              "Instruments",
              "Vocals",
              "Playlists",
              "Advanced",
            ].map((label, index) => (
              <div
                key={label}
                className="audioflume-music-filter-skeleton-row"
              >
                <span
                  className={`audioflume-music-filter-skeleton-label is-${index % 3}`}
                />
                <svg
                  className="audioflume-music-filter-skeleton-chevron"
                  viewBox="0 0 24 24"
                  width="11"
                  height="11"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M8.6 5.3a1.3 1.3 0 0 1 1.84.04l5.5 5.76a1.3 1.3 0 0 1 0 1.8l-5.5 5.76a1.3 1.3 0 0 1-1.88-1.8L13.2 12 8.56 7.14a1.3 1.3 0 0 1 .04-1.84Z"
                  />
                </svg>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function MusicPageSkeleton() {
  return (
    <div className="audioflume-music-skeleton" aria-hidden="true">
      <div className="audioflume-music-skeleton-feature-grid">
        {[0, 1].map((index) => (
          <div key={index} className="audioflume-music-skeleton-feature-card">
            <div className="audioflume-music-skeleton-feature-copy">
              <span className="audioflume-music-skeleton-block is-feature-title" />
              <span className="audioflume-music-skeleton-block is-feature-artist" />
              <div className="audioflume-music-skeleton-feature-pills">
                <span className="audioflume-music-skeleton-block is-pill" />
                <span className="audioflume-music-skeleton-block is-pill is-short" />
                <span className="audioflume-music-skeleton-block is-pill" />
                <span className="audioflume-music-skeleton-block is-pill is-short" />
              </div>
            </div>
            <span className="audioflume-music-skeleton-block is-feature-play" />
          </div>
        ))}
      </div>

      <div className="audioflume-music-skeleton-rows">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="audioflume-music-skeleton-row">
            <span className="audioflume-music-skeleton-block is-cover" />
            <span className="audioflume-music-skeleton-block is-vocal" />
            <div className="audioflume-music-skeleton-row-copy">
              <span className="audioflume-music-skeleton-block is-title" />
              <span className="audioflume-music-skeleton-block is-artist" />
            </div>
            <span className="audioflume-music-skeleton-block is-waveform" />
            <span className="audioflume-music-skeleton-block is-duration" />
            <span className="audioflume-music-skeleton-block is-genre" />
            <span className="audioflume-music-skeleton-block is-key" />
            <span className="audioflume-music-skeleton-block is-bpm" />
            <div className="audioflume-music-skeleton-actions">
              <span className="audioflume-music-skeleton-block is-action" />
              <span className="audioflume-music-skeleton-block is-action" />
              <span className="audioflume-music-skeleton-block is-license" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
const LICENSE_FILTER_VALUES = ["standard", "premium"] as const;
const SEMANTIC_SEARCH_DEBOUNCE_MS = 200;
const MIN_SEMANTIC_SEARCH_LENGTH = 2;

type LicenseFilterValue = (typeof LICENSE_FILTER_VALUES)[number];
type SemanticSearchState =
  | {
      query: string;
      status: "success";
      songIds: string[];
    }
  | {
      query: string;
      status: "failed";
      songIds: [];
    };

type ReferenceSearchState = {
  referenceId: string;
  query: string;
  name?: string;
  artist?: string;
  imageUrl?: string | null;
  status: "loading" | "success";
  songIds: string[];
};

function getStoredLicenseFilters(): LicenseFilterValue[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = window.localStorage.getItem(LICENSE_FILTER_STORAGE_KEY);
    if (!stored) return [];

    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return [...new Set(parsed)].filter(
      (value): value is LicenseFilterValue =>
        value === "standard" || value === "premium",
    );
  } catch {
    return [];
  }
}

function normalizeFilterValue(value: string) {
  return value.trim().toLowerCase();
}

const DIRECT_FILTER_SEARCH_TERMS = new Set(
  [
    ...MOOD_OPTIONS,
    ...GENRE_OPTIONS,
    ...REGION_OPTIONS,
    ...INSTRUMENT_OPTIONS,
    ...BUILD_OPTIONS,
    ...VOCALS_OPTIONS,
  ].map(normalizeFilterValue),
);

function isDirectFilterSearch(value: string) {
  return DIRECT_FILTER_SEARCH_TERMS.has(normalizeFilterValue(value));
}

function toFilterStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(toFilterStringArray);
  }

  if (typeof value !== "string") return [];

  return value
    .split(/[;,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getSongField(song: unknown, field: string) {
  if (!song || typeof song !== "object") return undefined;
  return (song as Record<string, unknown>)[field];
}

function getSongFilterValues(song: unknown, fields: string[]) {
  return fields.flatMap((field) =>
    toFilterStringArray(getSongField(song, field)),
  );
}

function optionIsUsedBySongValues(values: string[], option: string) {
  const normalizedOption = normalizeFilterValue(option);

  return values.some(
    (value) => normalizeFilterValue(value) === normalizedOption,
  );
}

function filterOptionsWithSongs<T extends string>(
  options: readonly T[],
  songs: readonly unknown[],
  fields: string[],
) {
  return options.filter((option) =>
    songs.some((song) =>
      optionIsUsedBySongValues(getSongFilterValues(song, fields), option),
    ),
  );
}

function getArtistFilterOptions(songs: readonly unknown[]) {
  const artists = new Map<string, string>();

  songs.forEach((song) => {
    const artist = String(getSongField(song, "artist") ?? "").trim();
    if (!artist) return;

    const normalizedArtist = normalizeFilterValue(artist);
    if (!artists.has(normalizedArtist)) artists.set(normalizedArtist, artist);
  });

  return [...artists.values()].sort((a, b) => a.localeCompare(b));
}

function songIsInstrumental(song: unknown) {
  return getSongField(song, "instrumental") === true;
}

function songIsLyrical(song: unknown) {
  return !songIsInstrumental(song);
}

export default function MusicPage() {
  const { userId, isLoaded } = useAccountSession();
  const searchParams = useSearchParams();
  const musicFilterStorageKey = userId
    ? `${MUSIC_FILTER_STORAGE_KEY_PREFIX}:${userId}`
    : null;

  const {
    filters,
    setFilters,
    hydrated: filtersHydrated,
  } = useFilterPersistence({
    storageKey: musicFilterStorageKey,
    authLoaded: isLoaded,
  });

  const { songs, loading: songsLoading, error: songsError } = useSongs();
  const { playlists } = usePlaylists();

  const { currentSong, isPlaying, setQueue, togglePlayPause } = usePlayer();
  const playerVisible = Boolean(currentSong);

  const [playlistSongIdsByPlaylistId, setPlaylistSongIdsByPlaylistId] =
    useState<Record<string, Set<string>>>({});
  const [selectedPlaylistSongIds, setSelectedPlaylistSongIds] =
    useState<Set<string> | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(
    () => searchParams.get("filters") !== "closed",
  );
  const [filtersClosing, setFiltersClosing] = useState(false);
  const [mobileFiltersActive, setMobileFiltersActive] = useState(false);
  const filterCloseTimeoutRef = useRef<number | null>(null);
  const desktopFiltersOpenRef = useRef(filtersOpen);

  useEffect(() => {
    const mobileFiltersQuery = window.matchMedia("(max-width: 690px)");

    const syncSidebarForViewport = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setFiltersClosing(false);
        setMobileFiltersActive(false);
        setFiltersOpen(false);
        return;
      }

      setFiltersClosing(false);
      setMobileFiltersActive(false);
      setFiltersOpen(desktopFiltersOpenRef.current);
    };

    if (mobileFiltersQuery.matches) {
      setMobileFiltersActive(false);
      setFiltersOpen(false);
    }

    mobileFiltersQuery.addEventListener("change", syncSidebarForViewport);

    return () => {
      mobileFiltersQuery.removeEventListener(
        "change",
        syncSidebarForViewport,
      );
    };
  }, []);

  useEffect(() => {
    return () => {
      if (filterCloseTimeoutRef.current !== null) {
        window.clearTimeout(filterCloseTimeoutRef.current);
      }
    };
  }, []);

  function openFilters() {
    if (filterCloseTimeoutRef.current !== null) {
      window.clearTimeout(filterCloseTimeoutRef.current);
      filterCloseTimeoutRef.current = null;
    }
    setFiltersClosing(false);
    setFiltersOpen(true);
  }

  function toggleFiltersOpen() {
    const isMobile = window.matchMedia("(max-width: 690px)").matches;

    if (filtersOpen) {
      closeFilters();
      return;
    }

    if (isMobile) {
      setMobileFiltersActive(true);
    } else {
      desktopFiltersOpenRef.current = true;
    }
    openFilters();
  }

  function closeFilters() {
    const isMobile = window.matchMedia("(max-width: 690px)").matches;
    const isFullscreenMobile = window.matchMedia("(max-width: 690px)").matches;

    if (!isMobile) {
      desktopFiltersOpenRef.current = false;
      setMobileFiltersActive(false);
      setFiltersOpen(false);
      return;
    }

    if (!isFullscreenMobile || !filtersOpen || filtersClosing) {
      setMobileFiltersActive(false);
      setFiltersOpen(false);
      return;
    }

    setFiltersClosing(true);
    filterCloseTimeoutRef.current = window.setTimeout(() => {
      setFiltersOpen(false);
      setFiltersClosing(false);
      setMobileFiltersActive(false);
      filterCloseTimeoutRef.current = null;
    }, 180);
  }
  const [selectedLicenseFilters, setSelectedLicenseFilters] =
    useState<LicenseFilterValue[]>([]);
  const [semanticSearchState, setSemanticSearchState] =
    useState<SemanticSearchState | null>(null);
  const [referenceSearchState, setReferenceSearchState] =
    useState<ReferenceSearchState | null>(null);
  const [searchBySongOpen, setSearchBySongOpen] = useState(false);
  const [searchBySongQuery, setSearchBySongQuery] = useState("");
  const [selectedBannerArtistId, setSelectedBannerArtistId] = useState<string | null>(null);
  const [featuredBannerArtists, setFeaturedBannerArtists] = useState<{
    id: string;
    name: string;
    designation: string | null;
    hero_image_url: string;
    hero_image_position_x: number;
    hero_image_position_y: number;
    overlay_opacity: number;
  }[]>([]);


  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function syncLicenseFilters() {
      setSelectedLicenseFilters(getStoredLicenseFilters());
    }

    syncLicenseFilters();
    window.addEventListener(LICENSE_FILTER_CHANGE_EVENT, syncLicenseFilters);

    return () => {
      window.removeEventListener(LICENSE_FILTER_CHANGE_EVENT, syncLicenseFilters);
    };
  }, []);

  useEffect(() => {
    const referenceSearch = searchParams.get("referenceSearch");
    const referenceTrackId = searchParams.get("referenceTrackId");
    if (!referenceSearch) return;

    if (referenceSearch === "open") {
      setSearchBySongOpen(true);
      return;
    }

    if (!filtersHydrated) return;

    setSearchBySongQuery(referenceSearch);
    setSearchBySongOpen(false);
    setFilters((current) =>
      current.search === referenceSearch
        ? current
        : {
            ...current,
            search: referenceSearch,
          },
    );

    if (!referenceTrackId) {
      setReferenceSearchState(null);
      return;
    }

    if (!userId) return;

    const handoff = takeReferenceSearchHandoff(
      referenceTrackId,
      referenceSearch,
    );

    if (handoff) {
      setReferenceSearchState({
        ...handoff,
        status: "success",
      });
      return;
    }

    const controller = new AbortController();

    setReferenceSearchState({
      referenceId: referenceTrackId,
      query: referenceSearch,
      status: "loading",
      songIds: [],
    });

    void fetch("/api/music/reference-search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ referenceId: referenceTrackId }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Reference search request failed");
        const data = await response.json();
        if (controller.signal.aborted) return;

        setReferenceSearchState({
          referenceId: referenceTrackId,
          query: referenceSearch,
          status: "success",
          songIds: getReferenceSearchMatchSongIds(data),
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("Reference music search failed:", error);
        setReferenceSearchState(null);
      });

    return () => controller.abort();
  }, [filtersHydrated, searchParams, setFilters, userId]);

  const search = filters.search;
  const directFilterSearch = isDirectFilterSearch(search);
  const selectedMoods = filters.selectedMoods;
  const selectedGenres = filters.selectedGenres;
  const selectedArtists = filters.selectedArtists;
  const selectedRegions = filters.selectedRegions;
  const selectedInstruments = filters.selectedInstruments;
  const selectedBuilds = filters.selectedBuilds;
  const selectedVocals = filters.selectedVocals;
  const selectedDurations = filters.selectedDurations;
  const selectedEditPoints = filters.selectedEditPoints;
  const excludedFilters = filters.excludedFilters;
  const excludedFilterCount = Object.values(excludedFilters).reduce((count, values) => count + values.length, 0);
  const instrumental = filters.instrumental;
  const bpmValue = filters.bpmValue;
  const keyValue = filters.keyValue;
  const selectedPlaylist = filters.selectedPlaylist;
  const selectedPlaylistId = selectedPlaylist?.id ?? null;

  const highlightedEditPointTypes =
    selectedEditPoints.filter(isCoreEditPointType);

  const setSearch = (value: string) => {
    setReferenceSearchState(null);
    setFilters((current) => ({ ...current, search: value }));
  };

  const clearReferenceSearch = () => {
    // Remove the URL handoff as well as in-memory state; otherwise a refresh
    // replays the reference-search request from referenceTrackId.
    const url = new URL(window.location.href);
    url.searchParams.delete("referenceSearch");
    url.searchParams.delete("referenceTrackId");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);

    setReferenceSearchState(null);
    setSearchBySongQuery("");
    setFilters((current) => ({ ...current, search: "" }));
  };
  const setSelectedMoods = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedMoods: values }));
  const setSelectedGenres = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedGenres: values }));
  const setSelectedArtists = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedArtists: values }));
  const setSelectedRegions = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedRegions: values }));
  const setSelectedInstruments = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedInstruments: values }));
  const setSelectedBuilds = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedBuilds: values }));
  const setSelectedVocals = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedVocals: values }));
  const setSelectedDurations = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedDurations: values }));
  const setSelectedEditPoints = (values: string[]) =>
    setFilters((current) => ({ ...current, selectedEditPoints: values }));
  const setInstrumental = (value: boolean) =>
    setFilters((current) => ({ ...current, instrumental: value }));
  const setBpmValue = (value: BpmFilterValue | null) =>
    setFilters((current) => ({ ...current, bpmValue: value }));
  const setKeyValue = (value: KeyFilterValue | null) =>
    setFilters((current) => ({ ...current, keyValue: value }));
  const setShowEditPointMarkers = (value: boolean) =>
    setFilters((current) => ({ ...current, showEditPointMarkers: value }));

  const availableFilterOptions = useMemo(() => {
    const moods = filterOptionsWithSongs(MOOD_OPTIONS, songs, [
      "moods",
      "mood",
    ]);
    const genres = filterOptionsWithSongs(GENRE_OPTIONS, songs, [
      "genres",
      "genre",
    ]);
    const artists = getArtistFilterOptions(songs);
    const regions = filterOptionsWithSongs(REGION_OPTIONS, songs, [
      "regions",
      "region",
    ]);
    const instruments = filterOptionsWithSongs(INSTRUMENT_OPTIONS, songs, [
      "instruments",
    ]);
    const builds = filterOptionsWithSongs(BUILD_OPTIONS, songs, [
      "builds",
      "build",
    ]);
    const vocals = filterOptionsWithSongs(VOCALS_OPTIONS, songs, ["vocals"]);
    const vocalFilters = [
      ...(songs.some(songIsInstrumental)
        ? [INSTRUMENTAL_VOCAL_FILTER_OPTION]
        : []),
      ...(songs.some(songIsLyrical) ? [LYRICAL_VOCAL_FILTER_OPTION] : []),
      ...vocals,
    ];
    const cuePoints = EDIT_POINT_FILTER_OPTIONS.filter((option) =>
      songs.some((song) => songMatchesEditPointFilter(song, option.type)),
    );
    const quickFilters = [...QUICK_FILTERS];

    return {
      moods,
      genres,
      artists,
      regions,
      instruments,
      builds,
      vocals: vocalFilters,
      cuePoints,
      quickFilters,
    };
  }, [songs]);

  const selectedVocalFilters = instrumental
    ? [INSTRUMENTAL_VOCAL_FILTER_OPTION, ...selectedVocals]
    : selectedVocals;

  function toggleVocalFilter(option: string) {
    if (option === INSTRUMENTAL_VOCAL_FILTER_OPTION) {
      setFilters((current) => {
        const nextInstrumental = !current.instrumental;

        return {
          ...current,
          instrumental: nextInstrumental,
          selectedVocals: nextInstrumental
            ? current.selectedVocals.filter(
                (value) => value !== LYRICAL_VOCAL_FILTER_OPTION,
              )
            : current.selectedVocals,
        };
      });
      return;
    }

    if (option === LYRICAL_VOCAL_FILTER_OPTION) {
      setFilters((current) => {
        const isSelected = current.selectedVocals.includes(
          LYRICAL_VOCAL_FILTER_OPTION,
        );

        return {
          ...current,
          instrumental: false,
          selectedVocals: isSelected
            ? current.selectedVocals.filter(
                (value) => value !== LYRICAL_VOCAL_FILTER_OPTION,
              )
            : [...current.selectedVocals, LYRICAL_VOCAL_FILTER_OPTION],
        };
      });
      return;
    }

    setFilters((current) => ({
      ...current,
      selectedVocals: current.selectedVocals.includes(option)
        ? current.selectedVocals.filter((value) => value !== option)
        : [...current.selectedVocals, option],
    }));
  }

  function toggleIn(values: string[], setValues: (next: string[]) => void, groupId: string) {
    return (option: string) => {
      setFilters((current) => ({
        ...current,
        excludedFilters: {
          ...current.excludedFilters,
          [groupId]: (current.excludedFilters[groupId] ?? []).filter((item) => item !== option),
        },
      }));
      setValues(values.includes(option) ? values.filter((item) => item !== option) : [...values, option]);
    };
  }

  function toggleExclude(groupId: string, option: string) {
    setFilters((current) => {
      const existing = current.excludedFilters[groupId] ?? [];
      const nextExcluded = existing.includes(option)
        ? existing.filter((value) => value !== option)
        : [...existing, option];
      const fieldByGroup: Record<string, keyof typeof current> = {
        mood: "selectedMoods",
        genre: "selectedGenres",
        artist: "selectedArtists",
        region: "selectedRegions",
        instruments: "selectedInstruments",
        vocals: "selectedVocals",
        build: "selectedBuilds",
      };
      const field = fieldByGroup[groupId];
      const selection = field ? current[field] : undefined;
      const nextSelection = Array.isArray(selection)
        ? selection.filter((value) => value !== option)
        : [];
      return {
        ...current,
        ...(field ? { [field]: nextSelection } : {}),
        ...(groupId === "vocals" && option === INSTRUMENTAL_VOCAL_FILTER_OPTION
          ? { instrumental: false }
          : {}),
        excludedFilters: { ...current.excludedFilters, [groupId]: nextExcluded },
      };
    });
  }

  function clearExcludeGroup(groupId: string) {
    setFilters((current) => ({
      ...current,
      excludedFilters: { ...current.excludedFilters, [groupId]: [] },
    }));
  }

  const playlistChipOptions = useMemo(
    () =>
      playlists.map((playlist) => ({
        id: String(playlist.id),
        name: playlist.name,
      })),
    [playlists],
  );

  const hasActiveFilters =
    excludedFilterCount > 0 ||
    search.trim().length > 0 ||
    selectedMoods.length > 0 ||
    selectedGenres.length > 0 ||
    selectedArtists.length > 0 ||
    selectedRegions.length > 0 ||
    selectedInstruments.length > 0 ||
    selectedBuilds.length > 0 ||
    selectedVocals.length > 0 ||
    selectedDurations.length > 0 ||
    selectedEditPoints.length > 0 ||
    instrumental ||
    bpmValue !== null ||
    keyValue !== null ||
    selectedPlaylist !== null;

  const hasActiveClearableFilters =
    excludedFilterCount > 0 ||
    selectedMoods.length > 0 ||
    selectedGenres.length > 0 ||
    selectedArtists.length > 0 ||
    selectedRegions.length > 0 ||
    selectedInstruments.length > 0 ||
    selectedBuilds.length > 0 ||
    selectedVocals.length > 0 ||
    selectedDurations.length > 0 ||
    selectedEditPoints.length > 0 ||
    instrumental ||
    bpmValue !== null ||
    keyValue !== null ||
    selectedPlaylist !== null ||
    selectedLicenseFilters.length > 0;

  const activeFilterCount =
    excludedFilterCount +
    selectedMoods.length +
    selectedGenres.length +
    selectedArtists.length +
    selectedRegions.length +
    selectedInstruments.length +
    selectedVocalFilters.length +
    selectedBuilds.length +
    selectedDurations.length +
    selectedEditPoints.length +
    selectedLicenseFilters.length +
    (bpmValue !== null ? 1 : 0) +
    (keyValue !== null ? 1 : 0) +
    (selectedPlaylist !== null ? 1 : 0);

  function clearLicenseFilters() {
    setSelectedLicenseFilters([]);

    try {
      window.localStorage.removeItem(LICENSE_FILTER_STORAGE_KEY);
    } catch {
      // Ignore storage failures; local state is already cleared.
    }

    window.dispatchEvent(new Event(LICENSE_FILTER_CHANGE_EVENT));
  }

  function clearAllFilters() {
    setFilters((current) => ({
      ...current,
      selectedMoods: [],
      selectedGenres: [],
      selectedArtists: [],
      selectedRegions: [],
      selectedInstruments: [],
      selectedBuilds: [],
      selectedVocals: [],
      selectedDurations: [],
      selectedEditPoints: [],
      excludedFilters: {},
      instrumental: false,
      bpmValue: null,
      keyValue: null,
      selectedPlaylist: null,
    }));
    clearLicenseFilters();
  }

  useEffect(() => {
    function handleSideFilterSectionClear(event: Event) {
      const customEvent = event as CustomEvent<{ sectionId?: string }>;
      const sectionId = customEvent.detail?.sectionId;
      if (!sectionId) return;

      if (sectionId === "licenses") {
        clearLicenseFilters();
        return;
      }

      setFilters((current) => {
        const excludedGroups = sectionId === "advanced"
          ? ["region", "build"]
          : [sectionId];
        if (!excludedGroups.some((id) => (current.excludedFilters[id] ?? []).length > 0)) return current;
        return {
          ...current,
          excludedFilters: {
            ...current.excludedFilters,
            ...Object.fromEntries(excludedGroups.map((id) => [id, []])),
          },
        };
      });

      setFilters((current) => {
        if (sectionId === "mood") {
          return { ...current, selectedMoods: [] };
        }

        if (sectionId === "genre") {
          return { ...current, selectedGenres: [] };
        }

        if (sectionId === "artist") {
          return { ...current, selectedArtists: [] };
        }

        if (sectionId === "region") {
          return { ...current, selectedRegions: [] };
        }

        if (sectionId === "instruments") {
          return { ...current, selectedInstruments: [] };
        }

        if (sectionId === "vocals") {
          return {
            ...current,
            selectedVocals: [],
            instrumental: false,
          };
        }

        if (sectionId === "build") {
          return { ...current, selectedBuilds: [] };
        }

        if (sectionId === "cuePoints") {
          return { ...current, selectedEditPoints: [] };
        }

        if (sectionId === "playlist") {
          return { ...current, selectedPlaylist: null };
        }

        if (sectionId === "duration") {
          return { ...current, selectedDurations: [] };
        }

        if (sectionId === "bpm") {
          return { ...current, bpmValue: null };
        }

        if (sectionId === "key") {
          return { ...current, keyValue: null };
        }

        if (sectionId === "advanced") {
          return {
            ...current,
            selectedRegions: [],
            selectedBuilds: [],
            selectedDurations: [],
            bpmValue: null,
            keyValue: null,
          };
        }

        if (sectionId === "display" && current.showEditPointMarkers) {
          return { ...current, showEditPointMarkers: false };
        }

        return current;
      });
    }

    window.addEventListener(
      SIDE_FILTER_SECTION_CLEAR_EVENT,
      handleSideFilterSectionClear,
    );

    return () => {
      window.removeEventListener(
        SIDE_FILTER_SECTION_CLEAR_EVENT,
        handleSideFilterSectionClear,
      );
    };
  }, [setFilters]);

  const effectiveShowEditPointMarkers = filters.showEditPointMarkers;

  useEffect(() => {
    const query = search.trim();

    if (
      !userId ||
      !filtersHydrated ||
      directFilterSearch ||
      (referenceSearchState !== null &&
        referenceSearchState.query === query) ||
      query.length < MIN_SEMANTIC_SEARCH_LENGTH
    ) {
      setSemanticSearchState(null);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/music/semantic-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Semantic search request failed");
        }

        const data = await response.json();
        const songIds = Array.isArray(data?.matches)
          ? data.matches.flatMap((match: unknown) => {
              if (!match || typeof match !== "object") return [];
              const songId = (match as Record<string, unknown>).songId;
              return typeof songId === "string" && songId ? [songId] : [];
            })
          : [];

        setSemanticSearchState({ query, status: "success", songIds });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Semantic music search failed:", error);
        setSemanticSearchState({ query, status: "failed", songIds: [] });
      }
    }, SEMANTIC_SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    directFilterSearch,
    filtersHydrated,
    referenceSearchState,
    search,
    userId,
  ]);

  useEffect(() => {
    if (!userId || !selectedPlaylistId) return;

    const playlistId = selectedPlaylistId;

    if (playlistSongIdsByPlaylistId[playlistId]) {
      setSelectedPlaylistSongIds(playlistSongIdsByPlaylistId[playlistId]);
      return;
    }

    let cancelled = false;

    async function loadPlaylistSongs() {
      setSelectedPlaylistSongIds(null);

      try {
        const res = await fetch(`/api/playlists/${playlistId}/songs`);
        if (!res.ok) throw new Error("Failed to load playlist songs");
        const data = await res.json();
        const ids = getPlaylistSongIdsFromResponse(data);

        if (cancelled) return;
        setPlaylistSongIdsByPlaylistId((current) => ({
          ...current,
          [playlistId]: ids,
        }));
        setSelectedPlaylistSongIds(ids);
      } catch (error) {
        console.error(error);
        if (!cancelled) setSelectedPlaylistSongIds(new Set());
      }
    }

    void loadPlaylistSongs();

    return () => {
      cancelled = true;
    };
  }, [playlistSongIdsByPlaylistId, selectedPlaylistId, userId]);

  useEffect(() => {
    if (!selectedPlaylistId) setSelectedPlaylistSongIds(null);
  }, [selectedPlaylistId]);

  useEffect(() => {
    if (!filtersHydrated || songsLoading || songs.length === 0) return;

    setFilters((current) => {
      const availableMoods = availableFilterOptions.moods as readonly string[];
      const availableGenres =
        availableFilterOptions.genres as readonly string[];
      const availableArtists =
        availableFilterOptions.artists as readonly string[];
      const availableRegions =
        availableFilterOptions.regions as readonly string[];
      const availableInstruments =
        availableFilterOptions.instruments as readonly string[];
      const availableBuilds =
        availableFilterOptions.builds as readonly string[];
      const availableVocals =
        availableFilterOptions.vocals as readonly string[];

      const nextSelectedMoods = current.selectedMoods.filter((value) =>
        availableMoods.includes(value),
      );
      const nextSelectedGenres = current.selectedGenres.filter((value) =>
        availableGenres.includes(value),
      );
      const nextSelectedArtists = current.selectedArtists.filter((value) =>
        availableArtists.includes(value),
      );
      const nextSelectedRegions = current.selectedRegions.filter((value) =>
        availableRegions.includes(value),
      );
      const nextSelectedInstruments = current.selectedInstruments.filter(
        (value) => availableInstruments.includes(value),
      );
      const nextSelectedBuilds = current.selectedBuilds.filter((value) =>
        availableBuilds.includes(value),
      );
      const nextSelectedVocals = current.selectedVocals.filter((value) =>
        availableVocals.includes(value),
      );
      const nextSelectedEditPoints = current.selectedEditPoints.filter((type) =>
        availableFilterOptions.cuePoints.some((option) => option.type === type),
      );
      const nextInstrumental =
        current.instrumental &&
        availableVocals.includes(INSTRUMENTAL_VOCAL_FILTER_OPTION);
      const availableExclusions: Record<string, readonly string[]> = {
        mood: availableMoods,
        genre: availableGenres,
        artist: availableArtists,
        region: availableRegions,
        instruments: availableInstruments,
        vocals: availableVocals,
        build: availableBuilds,
      };
      const nextExcludedFilters = Object.fromEntries(
        Object.entries(current.excludedFilters).map(([groupId, values]) => [
          groupId,
          values.filter((value) => availableExclusions[groupId]?.includes(value)),
        ]),
      );
      const excludedChanged = Object.entries(current.excludedFilters).some(
        ([groupId, values]) => values.length !== nextExcludedFilters[groupId]?.length,
      );

      const changed =
        excludedChanged ||
        nextSelectedMoods.length !== current.selectedMoods.length ||
        nextSelectedGenres.length !== current.selectedGenres.length ||
        nextSelectedArtists.length !== current.selectedArtists.length ||
        nextSelectedRegions.length !== current.selectedRegions.length ||
        nextSelectedInstruments.length !== current.selectedInstruments.length ||
        nextSelectedBuilds.length !== current.selectedBuilds.length ||
        nextSelectedVocals.length !== current.selectedVocals.length ||
        nextSelectedEditPoints.length !== current.selectedEditPoints.length ||
        nextInstrumental !== current.instrumental;

      if (!changed) return current;

      return {
        ...current,
        selectedMoods: nextSelectedMoods,
        selectedGenres: nextSelectedGenres,
        selectedArtists: nextSelectedArtists,
        selectedRegions: nextSelectedRegions,
        selectedInstruments: nextSelectedInstruments,
        selectedBuilds: nextSelectedBuilds,
        selectedVocals: nextSelectedVocals,
        selectedEditPoints: nextSelectedEditPoints,
        excludedFilters: nextExcludedFilters,
        instrumental: nextInstrumental,
      };
    });
  }, [
    availableFilterOptions,
    filtersHydrated,
    setFilters,
    songs.length,
    songsLoading,
  ]);

  const filteredSongs = useMemo(() => {
    if (!filtersHydrated) return [];

    const playlistSongs = selectedPlaylistId
      ? songs.filter((song) => {
          if (!selectedPlaylistSongIds) return false;
          const identityValues = getMusicSongIdentityValues(song);
          return identityValues.some((id) => selectedPlaylistSongIds.has(id));
        })
      : songs;

    const licenseSongs =
      selectedLicenseFilters.length === 0 || selectedLicenseFilters.length === 2
        ? playlistSongs
        : playlistSongs.filter((song) => {
            const licenseType: LicenseFilterValue =
              song.licenseType === "premium" ? "premium" : "standard";
            return selectedLicenseFilters.includes(licenseType);
          });

    const artistSongs =
      selectedArtists.length === 0
        ? licenseSongs
        : licenseSongs.filter((song) => {
            const artist = normalizeFilterValue(String(song.artist ?? ""));
            return selectedArtists.some(
              (selectedArtist) =>
                normalizeFilterValue(selectedArtist) === artist,
            );
          });
    const lyrical = selectedVocals.includes(LYRICAL_VOCAL_FILTER_OPTION);
    const selectedVocalCharacteristics = selectedVocals.filter(
      (value) => value !== LYRICAL_VOCAL_FILTER_OPTION,
    );
    const vocalTypeSongs = lyrical
      ? artistSongs.filter(songIsLyrical)
      : artistSongs;

    const cleanSearch = search.trim();
    const referenceSearchActive =
      referenceSearchState !== null &&
      referenceSearchState.query === cleanSearch;
    const referenceSongIds =
      referenceSearchActive && referenceSearchState.status === "success"
        ? referenceSearchState.songIds
        : null;
    const semanticSongIds =
      semanticSearchState?.status === "success" &&
      semanticSearchState.query === cleanSearch
        ? semanticSearchState.songIds
        : null;
    const orderedSongIds = referenceSongIds ?? semanticSongIds;
    const semanticOrder = orderedSongIds
      ? new Map(orderedSongIds.map((songId, index) => [songId, index]))
      : null;

    const includedSongs = filterMusicLibrarySongs(vocalTypeSongs, {
      search: semanticOrder || referenceSearchActive ? "" : search,
      selectedMoods,
      selectedGenres,
      selectedRegions,
      selectedInstruments,
      selectedBuilds,
      selectedVocals: selectedVocalCharacteristics,
      selectedDurations,
      selectedEditPoints,
      instrumental,
      bpmValue,
      keyValue,
    });

    const excludedFields: Record<string, string[]> = {
      mood: ["moods", "mood"],
      genre: ["genres", "genre"],
      artist: ["artist"],
      region: ["regions", "region"],
      instruments: ["instruments"],
      vocals: ["vocals"],
      build: ["builds", "build"],
    };
    const nextSongs = excludedFilterCount === 0
      ? includedSongs
      : includedSongs.filter((song) => !Object.entries(excludedFilters).some(([groupId, values]) => {
          if (!values.length) return false;
          if (groupId === "vocals") {
            if (values.includes(INSTRUMENTAL_VOCAL_FILTER_OPTION) && songIsInstrumental(song)) return true;
            if (values.includes(LYRICAL_VOCAL_FILTER_OPTION) && songIsLyrical(song)) return true;
          }
          const fields = excludedFields[groupId];
          return fields ? values.some((value) =>
            optionIsUsedBySongValues(getSongFilterValues(song, fields), value),
          ) : false;
        }));

    if (!semanticOrder) return nextSongs;

    return nextSongs
      .flatMap((song) => {
        const order = getMusicSongIdentityValues(song).reduce<number | null>(
          (currentOrder, id) => {
            const nextOrder = semanticOrder.get(id);
            if (nextOrder === undefined) return currentOrder;
            if (currentOrder === null) return nextOrder;
            return Math.min(currentOrder, nextOrder);
          },
          null,
        );

        return order === null ? [] : [{ song, order }];
      })
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.song);
  }, [
    bpmValue,
    excludedFilters,
    excludedFilterCount,
    filtersHydrated,
    instrumental,
    keyValue,
    search,
    selectedArtists,
    selectedBuilds,
    selectedDurations,
    selectedEditPoints,
    selectedGenres,
    selectedInstruments,
    selectedLicenseFilters,
    selectedMoods,
    selectedPlaylistId,
    selectedPlaylistSongIds,
    selectedRegions,
    selectedVocals,
    referenceSearchState,
    semanticSearchState,
    songs,
  ]);

  const displayedSongs = filteredSongs;

  useEffect(() => {
    setQueue(displayedSongs);
  }, [displayedSongs, setQueue]);

  const loadingPlaylistSongs =
    !!selectedPlaylistId && selectedPlaylistSongIds === null;

  const showSongSkeleton =
    !songsError &&
    (!filtersHydrated ||
      (songsLoading && songs.length === 0) ||
      loadingPlaylistSongs);

  // A sentence is filtered as literal text before its semantic request resolves.
  // Do not render a false empty state during debounce or while that request is running.
  const semanticSearchPending =
    Boolean(userId) &&
    filtersHydrated &&
    !directFilterSearch &&
    !(referenceSearchState && referenceSearchState.query === search.trim()) &&
    search.trim().length >= MIN_SEMANTIC_SEARCH_LENGTH &&
    (!semanticSearchState ||
      semanticSearchState.query !== search.trim());
  const showResultsSkeleton =
    showSongSkeleton || (semanticSearchPending && displayedSongs.length === 0);

  const filterChipGroups = [
    {
      id: "mood",
      label: "Scene",
      options: availableFilterOptions.moods,
      selected: selectedMoods,
      onToggle: toggleIn(selectedMoods, setSelectedMoods, "mood"),
      onClear: () => setSelectedMoods([]),
    },
    {
      id: "genre",
      label: "Genre",
      options: availableFilterOptions.genres,
      selected: selectedGenres,
      onToggle: toggleIn(selectedGenres, setSelectedGenres, "genre"),
      onClear: () => setSelectedGenres([]),
    },
    {
      id: "artist",
      label: "Artists",
      options: availableFilterOptions.artists,
      selected: selectedArtists,
      onToggle: toggleIn(selectedArtists, setSelectedArtists, "artist"),
      onClear: () => setSelectedArtists([]),
    },
    {
      id: "region",
      label: "Region",
      options: availableFilterOptions.regions,
      selected: selectedRegions,
      onToggle: toggleIn(selectedRegions, setSelectedRegions, "region"),
      onClear: () => setSelectedRegions([]),
    },
    {
      id: "instruments",
      label: "Instruments",
      options: availableFilterOptions.instruments,
      selected: selectedInstruments,
      onToggle: toggleIn(selectedInstruments, setSelectedInstruments, "instruments"),
      onClear: () => setSelectedInstruments([]),
    },
    {
      id: "vocals",
      label: "Vocals",
      options: availableFilterOptions.vocals,
      selected: selectedVocalFilters,
      onToggle: toggleVocalFilter,
      onClear: () =>
        setFilters((current) => ({
          ...current,
          selectedVocals: [],
          instrumental: false,
        })),
    },
    {
      id: "build",
      label: "Build",
      options: availableFilterOptions.builds,
      selected: selectedBuilds,
      onToggle: toggleIn(selectedBuilds, setSelectedBuilds, "build"),
      onClear: () => setSelectedBuilds([]),
    },
  ].map((group) => ({
    ...group,
    excluded: excludedFilters[group.id] ?? [],
    onToggleExclude: (option: string) => toggleExclude(group.id, option),
    onToggle: (option: string) => {
      group.onToggle(option);
      if (group.id === "vocals") {
        setFilters((current) => ({
          ...current,
          excludedFilters: {
            ...current.excludedFilters,
            vocals: (current.excludedFilters.vocals ?? []).filter((value) => value !== option),
          },
        }));
      }
    },
    onClear: () => {
      group.onClear();
      clearExcludeGroup(group.id);
    },
  }));

  const originalFilterPillsRef = useRef<HTMLDivElement>(null);
  const [showFilterPillDock, setShowFilterPillDock] = useState(false);

  const activeFilterPills = [
    ...Object.entries(excludedFilters).flatMap(([groupId, values]) =>
      values.map((value) => ({
        id: `exclude-${groupId}-${value}`,
        label: value === "Tense" ? "Tension" : value,
        onRemove: () => toggleExclude(groupId, value),
      })),
    ),
    ...filterChipGroups.flatMap((group) =>
      group.selected.map((value) => ({
        id: `${group.id}-${value}`,
        label: value === "Tense" ? "Tension" : value,
        onRemove: () => group.onToggle(value),
      })),
    ),
    ...selectedDurations.map((value) => ({
      id: `duration-${value}`,
      label: value,
      onRemove: () => setSelectedDurations(selectedDurations.filter((item) => item !== value)),
    })),
    ...selectedEditPoints.map((value) => ({
      id: `edit-point-${value}`,
      label: value,
      onRemove: () => setSelectedEditPoints(selectedEditPoints.filter((item) => item !== value)),
    })),
    ...(bpmValue ? [{
      id: "bpm",
      label: bpmValue.mode === "exact" ? `${bpmValue.exact} BPM` : `${bpmValue.low}–${bpmValue.high} BPM`,
      onRemove: () => setBpmValue(null),
    }] : []),
    ...(keyValue ? [{
      id: "key",
      label: [keyValue.note, keyValue.scale ? keyValue.scale.charAt(0).toUpperCase() + keyValue.scale.slice(1) : ""].filter(Boolean).join(" "),
      onRemove: () => setKeyValue(null),
    }] : []),
    ...(selectedPlaylist ? [{
      id: `playlist-${selectedPlaylist.id}`,
      label: selectedPlaylist.name,
      onRemove: () => setFilters((current) => ({ ...current, selectedPlaylist: null })),
    }] : []),
    ...selectedLicenseFilters.map((value) => ({
      id: `license-${value}`,
      label: `${value.charAt(0).toUpperCase() + value.slice(1)} licence`,
      onRemove: () => {
        const next = selectedLicenseFilters.filter((item) => item !== value);
        setSelectedLicenseFilters(next);
        try {
          if (next.length) window.localStorage.setItem(LICENSE_FILTER_STORAGE_KEY, JSON.stringify(next));
          else window.localStorage.removeItem(LICENSE_FILTER_STORAGE_KEY);
        } catch {
          // State is updated even when storage is unavailable.
        }
        window.dispatchEvent(new Event(LICENSE_FILTER_CHANGE_EVENT));
      },
    })),
  ];

  useEffect(() => {
    if (activeFilterPills.length === 0) {
      setShowFilterPillDock(false);
      return;
    }

    let previousY = window.scrollY;
    const updateDock = () => {
      const currentY = window.scrollY;
      const delta = currentY - previousY;
      previousY = currentY;
      const original = originalFilterPillsRef.current;
      const pastOriginal = original !== null &&
        original.getBoundingClientRect().bottom < -120;

      if (!pastOriginal) {
        setShowFilterPillDock(false);
      } else if (delta > 3) {
        setShowFilterPillDock(false);
      } else if (delta < -3) {
        setShowFilterPillDock(true);
      }
    };

    window.addEventListener("scroll", updateDock, { passive: true });
    window.addEventListener("resize", updateDock);
    return () => {
      window.removeEventListener("scroll", updateDock);
      window.removeEventListener("resize", updateDock);
    };
  }, [activeFilterPills.length]);

  const showOriginalsBanner = selectedArtists.some(
    (artist) => normalizeFilterValue(artist) === normalizeFilterValue("Audioflume"),
  );
  const showFeaturedSongShelf = true;
  const selectedBannerArtist = featuredBannerArtists.find(
    (artist) =>
      artist.id === selectedBannerArtistId &&
      selectedArtists.length === 1 &&
      normalizeFilterValue(selectedArtists[0]) === normalizeFilterValue(artist.name),
  );

  useEffect(() => {
    if (!showFeaturedSongShelf) return;

    const controller = new AbortController();

    void fetch("/api/music-featured-artists", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted) return;
        const artists = Array.isArray(data?.artists) ? data.artists : [];
        setFeaturedBannerArtists(
          artists
            .filter((artist: { hero_image_url?: unknown; name?: unknown }) =>
              typeof artist.hero_image_url === "string" &&
              artist.hero_image_url.trim().length > 0 &&
              typeof artist.name === "string" &&
              artist.name.trim().length > 0,
            )
            .slice(0, 4)
            .map((artist: {
              id: string;
              name: string;
              designation: string | null;
              hero_image_url: string;
              hero_image_position_x: number;
              hero_image_position_y: number;
              overlay_opacity: number;
            }) => ({
              id: artist.id,
              name: artist.name,
              designation: artist.designation,
              hero_image_url: artist.hero_image_url,
              hero_image_position_x: artist.hero_image_position_x,
              hero_image_position_y: artist.hero_image_position_y,
              overlay_opacity: artist.overlay_opacity,
            })),
        );
      })
      .catch(() => {
        // Keep the existing banner image if the featured artist list is unavailable.
      });

    return () => controller.abort();
  }, [showFeaturedSongShelf]);


  return (
    <main className="audioflume-music-page min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <div
        className={`audioflume-music-page-searchbar${filtersOpen ? " is-filters-open" : ""}`}
      >
        <button
          type="button"
          className="audioflume-home-reference-searchbar-filters"
          aria-expanded={filtersOpen}
          onClick={toggleFiltersOpen}
        >
          <span className="audioflume-music-filter-button-icon" aria-hidden="true">
            <svg
              className="audioflume-music-filter-button-filter-icon"
              viewBox="0 0 24 24"
            >
              <path d="M5 4v16M12 4v16M19 4v16M2 8h6M9 15h6M16 10h6" />
            </svg>
            <XIcon
              className="audioflume-music-filter-button-close-icon"
              size={22}
            />
          </span>
          <span>Filters</span>
        </button>

        <GlobalMusicSearchField
          variant="standard"
          value={search}
          onChange={setSearch}
          onClear={clearReferenceSearch}
          inputRef={searchInputRef}
        />

        <div className="audioflume-music-page-searchbar-sort">
          <MusicFindSimilarButton
            open={searchBySongOpen}
            onClick={() => {
              setSearchBySongQuery("");
              setSearchBySongOpen(true);
            }}
          />
        </div>
      </div>

      {activeFilterPills.length > 0 ? (
        <div
          className={`audioflume-music-active-filter-dock${filtersOpen ? " is-filters-open" : ""}${showFilterPillDock ? " is-visible" : ""}`}
          aria-label="Active music filters quick access"
          aria-hidden={!showFilterPillDock}
          inert={!showFilterPillDock}
        >
          <div className="audioflume-music-active-filter-dock-pills">
            {activeFilterPills.map((pill) => (
              <button
                key={pill.id}
                type="button"
                className="audioflume-music-active-filter-pill"
                onClick={pill.onRemove}
                aria-label={`Remove ${pill.label} filter`}
              >
                {pill.id.startsWith("exclude-") ? (<svg className="audioflume-music-exclude-pill-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M5.6 5.6L18.4 18.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>) : null}
                <span>{pill.label}</span>
                <XIcon size={12} />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <ReferenceSearchModal
        open={searchBySongOpen}
        value={searchBySongQuery}
        onChange={setSearchBySongQuery}
        onClose={() => setSearchBySongOpen(false)}
        onSubmit={async (query, result, signal) => {
          if (signal?.aborted) return;
          if (result?.kind !== "track") {
            setSearchBySongQuery(query);
            setSearchBySongOpen(false);
            setSearch(query);
            return;
          }

          try {
            const response = await fetch("/api/music/reference-search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ referenceId: result.id }),
              signal,
            });

            if (!response.ok) {
              const errorResponse = await response.json().catch(() => null);
              throw new Error(
                typeof errorResponse?.error === "string"
                  ? errorResponse.error
                  : `Reference search failed (HTTP ${response.status})`,
              );
            }

            const data = await response.json();
            if (signal?.aborted) return;
            setSearchBySongQuery(query);
            setFilters((current) => ({ ...current, search: query }));
            setSemanticSearchState(null);
            setReferenceSearchState({
              referenceId: result.id,
              query,
              name: result.name,
              artist: result.artist,
              imageUrl: result.imageUrl,
              status: "success",
              songIds: getReferenceSearchMatchSongIds(data),
            });
            setSearchBySongOpen(false);
          } catch (error) {
            if (signal?.aborted) return;
            console.error("Reference music search failed:", error);
            throw error;
          }
        }}
      />

      <section
        className={`music-page-content-shell min-h-screen pt-14 transition-[margin-left] duration-200 ${
          filtersOpen
            ? "is-filter-open ml-[var(--sidebar-width)]"
            : "is-filter-closed ml-0"
        }${mobileFiltersActive ? " is-mobile-filter-open" : ""}${filtersClosing ? " is-filter-closing" : ""}`}
      >
        <div className="fw-music-content-column">
          {showSongSkeleton ? (
            <MusicFilterColumnSkeleton open={filtersOpen} />
          ) : (
                      <MusicFilterPanel
                        open={filtersOpen}
                        accordion
                        groups={filterChipGroups}
                        playlists={playlistChipOptions}
                        selectedPlaylistId={
                          selectedPlaylistId ? String(selectedPlaylistId) : null
                        }
                        onSelectPlaylist={(playlist) =>
                          setFilters((current) => ({
                            ...current,
                            selectedPlaylist: playlist
                              ? { id: playlist.id, name: playlist.name }
                              : null,
                          }))
                        }
                        bpmValue={bpmValue}
                        onBpmChange={setBpmValue}
                        keyValue={keyValue}
                        onKeyChange={setKeyValue}
                        selectedDurations={selectedDurations}
                        onDurationsChange={setSelectedDurations}
                        groupAdvancedControls
                        advancedCountControls
                        showMobileCloseButton
                        advancedGroupIds={["build", "region"]}
                        markersActive={effectiveShowEditPointMarkers}
                        markersDisabled={!filtersHydrated}
                        onToggleMarkers={() =>
                          setShowEditPointMarkers(!effectiveShowEditPointMarkers)
                        }
                        hasActive={hasActiveClearableFilters}
                        onClearAll={clearAllFilters}
                        onClose={closeFilters}
                      />
          )}
          <MusicQuickChips>
            {availableFilterOptions.quickFilters.map((filter) => {
              const isActive = selectedGenres.includes(filter);

              return (
                <MusicQuickChip
                  key={filter}
                  active={isActive}
                  onClick={() =>
                    setSelectedGenres(
                      isActive
                        ? selectedGenres.filter((genre) => genre !== filter)
                        : [...selectedGenres, filter],
                    )
                  }
                >
                  {filter}
                </MusicQuickChip>
              );
            })}
          </MusicQuickChips>

          {songsError && (
            <div className="px-5 py-4 text-sm text-[var(--danger)]">
              Failed to load songs. Showing cached results where available.
            </div>
          )}

          <MusicListShell
            title={selectedPlaylist ? selectedPlaylist.name : "All tracks"}
            meta={`${displayedSongs.length} of ${songs.length} tracks`}
          >
            {showResultsSkeleton ? (
              <MusicPageSkeleton />
            ) : (
              <>
                {referenceSearchState ? (
                  <div
                    className="audioflume-music-reference-summary"
                    style={
                      referenceSearchState.imageUrl
                        ? ({
                            "--audioflume-reference-summary-image": `url("${referenceSearchState.imageUrl}")`,
                          } as React.CSSProperties)
                        : undefined
                    }
                  >
                    {referenceSearchState.imageUrl ? (
                      <img
                        src={referenceSearchState.imageUrl}
                        alt=""
                        draggable={false}
                      />
                    ) : (
                      <span className="audioflume-music-reference-summary-artwork">
                        <WaveformIcon size={18} />
                      </span>
                    )}

                    <div className="audioflume-music-reference-summary-main">
                      <small>Reference match</small>
                      <strong>
                        {referenceSearchState.name || referenceSearchState.query}
                      </strong>
                    </div>

                    <div className="audioflume-music-reference-summary-meta">
                      {referenceSearchState.artist ? (
                        <span>{referenceSearchState.artist}</span>
                      ) : null}
                      <span>
                        {referenceSearchState.status === "loading"
                          ? "Finding close matches…"
                          : `${referenceSearchState.songIds.length} close ${referenceSearchState.songIds.length === 1 ? "match" : "matches"}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={clearReferenceSearch}
                      className="audioflume-music-reference-summary-remove"
                      aria-label="Remove reference search"
                    >
                      <XIcon size={15} />
                    </button>
                  </div>
                ) : showOriginalsBanner && !selectedBannerArtist ? (
                  <div
                    className="audioflume-music-originals-summary"
                    role="img"
                    aria-label="Audioflume Originals"
                  >
                    <div className="audioflume-music-originals-summary-logo">
                      <AudioflumeOriginalsLogo />
                    </div>
                    <div className="audioflume-music-originals-summary-meta">
                      <span className="audioflume-music-originals-summary-meta-left">
                        LIFETIME ACCESS TO ORIGINAL IN-HOUSE MADE MUSIC
                      </span>
                      <span className="audioflume-music-originals-summary-meta-right">
                        <s>REGULAR $299</s>&nbsp;&nbsp; LIMITED TIME ONLY $99
                      </span>
                    </div>
                  </div>
                ) : showFeaturedSongShelf || selectedBannerArtist ? (
                  <div className="audioflume-music-home-hero" style={{ "--audioflume-music-hero-bottom-gap": activeFilterPills.length > 0 ? "10px" : "32px" } as CSSProperties}>
                    <SlidingShelfShell label="featured artist banners" itemCount={selectedBannerArtist ? 1 : featuredBannerArtists.length || 1}>
                      {(selectedBannerArtist ? [selectedBannerArtist] : featuredBannerArtists.length ? featuredBannerArtists : [null]).map((artist, index) => (
                        <div
                          key={artist?.id ?? "music-banner-fallback"}
                          className="audioflume-music-home-hero-frame"
                          style={artist ? {
                            "--audioflume-music-featured-image": `url("${artist.hero_image_url.replaceAll('"', '\\"')}")`,
                            "--audioflume-music-featured-position": `${artist.hero_image_position_x}% ${artist.hero_image_position_y}%`,
                            "--audioflume-music-featured-overlay": artist.overlay_opacity / 100,
                          } as CSSProperties : undefined}
                        >
                          <HomeHeroBanner backgroundOnly />
                          <div className="audioflume-music-home-hero-content">
                            {(artist?.name ?? "Judah Earl").trim().toLowerCase() === "judah earl" ? (
                              <img className="audioflume-music-home-hero-founding-mark" src="/founding-artist-mark.svg" alt="Founding Artist" />
                            ) : null}
                            <div className="audioflume-music-home-hero-footer">
                              <button
                                type="button"
                                className="audioflume-music-home-hero-link"
                                onClick={() => {
                                   setSelectedBannerArtistId(artist?.id ?? null);
                                   setSelectedArtists([artist?.name ?? "Judah Earl"]);
                                 }}
                              >
                                Explore music from {artist?.name ?? "Judah Earl"} <ArrowUpRightIcon size={24} strokeWidth={1.5} />
                              </button>
                              <span className="audioflume-music-home-hero-credit">
                                {artist?.name ?? "Judah Earl"}
                                {artist?.designation ? <> <span aria-hidden="true">•</span> {artist.designation}</> : null}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </SlidingShelfShell>
                  </div>
                ) : null}

                {activeFilterPills.length > 0 ? (
                  <div ref={originalFilterPillsRef} className="audioflume-music-active-filter-pills" aria-label="Active music filters">
                    {activeFilterPills.map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        className="audioflume-music-active-filter-pill"
                        onClick={pill.onRemove}
                        aria-label={`Remove ${pill.label} filter`}
                      >
                        {pill.id.startsWith("exclude-") ? (<svg className="audioflume-music-exclude-pill-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M5.6 5.6L18.4 18.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>) : null}
                        <span>{pill.label}</span>
                        <XIcon size={12} />
                      </button>
                    ))}
                  </div>
                ) : null}

                {displayedSongs.length === 0 ? (
                  <MusicLibraryEmptyState
                    title="No songs found"
                    description={
                      referenceSearchState
                        ? "Try a different reference track."
                        : hasActiveFilters
                          ? "Clear a filter or search for something different."
                          : "No tracks are available right now."
                    }
                  />
                ) : (
                  displayedSongs.map((song, index) => (
                    <SongCard
                      key={getMusicSongStableId(song, index)}
                      song={song}
                      highlightedEditPointTypes={highlightedEditPointTypes}
                      showEditPointMarkers={effectiveShowEditPointMarkers}
                    />
                  ))
                )}
              </>
            )}
          </MusicListShell>
        </div>

        <Footer playerPadding={playerVisible} pageGutter={false} showTopBorder={false} />
      </section>
    </main>
  );
}
