import type { EditPoints, Song } from "@/lib/types";
import { supabaseServer } from "@/lib/supabaseServer";

type StemItem = {
  name: string;
  url: string;
};

type SongEditPointRow = {
  id: string;
  song_id: string;
  type: string;
  time_seconds: number | string;
  label: string | null;
  confidence: number | string | null;
  source: string | null;
};

type SongArtistLinkRow = {
  song_id: string;
  artist_id: string;
  position: number;
};

type SongArtistProfileRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getStemNameFromUrl(url: string, index: number) {
  const decodedUrl = decodeURIComponent(url);
  const filename =
    decodedUrl
      .split("/")
      .pop()
      ?.replace(/\.[^/.]+$/, "") || "";

  if (filename) {
    return filename
      .replaceAll("-", " ")
      .replaceAll("_", " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  return `Stem ${index + 1}`;
}

function parseStems(value: string | null): StemItem[] {
  if (!value) return [];

  return value
    .split("\n")
    .map((url, index) => {
      const cleanUrl = url.trim();
      if (!cleanUrl) return null;
      return {
        name: getStemNameFromUrl(cleanUrl, index),
        url: cleanUrl,
      };
    })
    .filter((item): item is StemItem => Boolean(item));
}

function inferStreamingUrls(audioUrl: string) {
  try {
    const url = new URL(audioUrl);
    const pathParts = url.pathname.split("/").filter(Boolean);
    const audioIndex = pathParts.indexOf("audio");

    if (audioIndex <= 1) {
      return {
        playbackUrl: "",
        hlsUrl: "",
      };
    }

    const basePath = pathParts.slice(0, audioIndex).join("/");
    const origin = `${url.origin}/`;

    return {
      playbackUrl: `${origin}${basePath}/playback/preview.mp3`,
      hlsUrl: `${origin}${basePath}/hls/index.m3u8`,
    };
  } catch {
    return {
      playbackUrl: "",
      hlsUrl: "",
    };
  }
}

function emptyEditPoints() {
  return JSON.stringify({ markers: [], ranges: [] });
}

function editPointRowsToJson(rows: SongEditPointRow[] = []) {
  const markers = rows.flatMap((row) => {
    const time = Number(row.time_seconds);

    if (!Number.isFinite(time)) return [];

    return [
      {
        id: row.id,
        label: row.label || row.type,
        time,
        type: row.type,
        confidence: row.confidence == null ? undefined : Number(row.confidence),
        source: row.source || undefined,
      },
    ];
  });

  const editPoints: EditPoints = {
    markers,
    ranges: [],
  };

  return JSON.stringify(editPoints);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSongRow(row: any): Song {
  const audioUrl = String(row.audio_url || "");
  const storedPlaybackUrl = String(row.playback_url || "");
  const storedHlsUrl = String(row.hls_url || "");
  const hasStreamingAssets = Boolean(storedPlaybackUrl || storedHlsUrl);
  const inferredStreamingUrls = hasStreamingAssets
    ? inferStreamingUrls(audioUrl)
    : { playbackUrl: "", hlsUrl: "" };
  const sizeBytes = Number(row.size_bytes || 0) || undefined;

  return {
    id: String(row.id),
    title: String(row.title || ""),
    artist: String(row.artist || ""),
    audioUrl,
    playbackUrl:
      storedPlaybackUrl || inferredStreamingUrls.playbackUrl || audioUrl,
    hlsUrl: storedHlsUrl || inferredStreamingUrls.hlsUrl,
    coverArt: row.cover_url ? String(row.cover_url) : null,
    stems: parseStems(row.stems),
    waveformPeaks: String(row.waveform_peaks || "[]"),
    duration: Number(row.duration || 0),
    key: String(row.key || ""),
    bpm: Number(row.bpm || 0),
    genres: Array.isArray(row.genres) ? row.genres : [],
    moods: Array.isArray(row.moods) ? row.moods : [],
    regions: Array.isArray(row.regions) ? row.regions : [],
    instruments: Array.isArray(row.instruments) ? row.instruments : [],
    builds: Array.isArray(row.builds) ? row.builds : [],
    vocals: Array.isArray(row.vocals) ? row.vocals : [],
    instrumental: Boolean(row.instrumental),
    aiGenerated: Boolean(row.ai_generated),
    licenseType: row.license_type === "premium" ? "premium" : "standard",
    premiumPriceCents: row.license_type === "premium" && typeof row.premium_price_cents === "number" && row.premium_price_cents > 0 ? row.premium_price_cents : null,
    editPoints: String(row.edit_points || emptyEditPoints()),
    downloadCount: Number(row.download_count || 0),
    sizeBytes,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

export async function attachPrimaryArtistProfiles<T extends Song>(songs: T[]) {
  const songIds = [...new Set(songs.map((song) => song.id).filter((id) => UUID_PATTERN.test(id)))];

  if (songIds.length === 0) return songs;

  const { data: links, error: linksError } = await supabaseServer
    .from("song_artists")
    .select("song_id, artist_id, position")
    .in("song_id", songIds)
    .eq("role", "primary")
    .order("position", { ascending: true });

  if (linksError || !links?.length) return songs;

  const primaryArtistIdBySongId = new Map<string, string>();
  for (const link of links as SongArtistLinkRow[]) {
    if (!primaryArtistIdBySongId.has(link.song_id)) {
      primaryArtistIdBySongId.set(link.song_id, link.artist_id);
    }
  }

  const artistIds = [...new Set(primaryArtistIdBySongId.values())];
  if (artistIds.length === 0) return songs;

  const { data: artists, error: artistsError } = await supabaseServer
    .from("artists")
    .select("id, name, slug, status")
    .in("id", artistIds);

  if (artistsError || !artists?.length) return songs;

  const artistsById = new Map(
    (artists as SongArtistProfileRow[]).map((artist) => [artist.id, artist]),
  );

  return songs.map((song) => {
    const artistId = primaryArtistIdBySongId.get(song.id);
    const artist = artistId ? artistsById.get(artistId) : undefined;

    if (!artistId || !artist) return song;

    return {
      ...song,
      artist: artist.name,
      artistId,
      artistSlug: artist.status === "approved" ? artist.slug : undefined,
    };
  });
}

export async function attachEditPoints(songs: Song[]) {
  const songIds = songs.map((song) => song.id);

  if (songIds.length === 0) return songs;

  const { data, error } = await supabaseServer
    .from("song_edit_points")
    .select("id, song_id, type, time_seconds, label, confidence, source")
    .in("song_id", songIds)
    .order("time_seconds", { ascending: true });

  if (error) {
    return songs;
  }

  const editPointsBySongId = new Map<string, SongEditPointRow[]>();

  for (const row of (data ?? []) as SongEditPointRow[]) {
    const current = editPointsBySongId.get(row.song_id) ?? [];
    current.push(row);
    editPointsBySongId.set(row.song_id, current);
  }

  return songs.map((song) => {
    const rows = editPointsBySongId.get(song.id) ?? [];

    return {
      ...song,
      editPoints: rows.length > 0 ? editPointRowsToJson(rows) : song.editPoints,
    };
  });
}

export async function getSongs(): Promise<Song[]> {
  const { data, error } = await supabaseServer
    .from("songs")
    .select("*")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const songs = await attachEditPoints((data ?? []).map(normalizeSongRow));
  return attachPrimaryArtistProfiles(songs);
}

export async function getSongById(id: string): Promise<Song | null> {
  const { data, error } = await supabaseServer
    .from("songs")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) return null;

  const [song] = await attachEditPoints([normalizeSongRow(data)]);
  const [songWithArtist] = await attachPrimaryArtistProfiles([song]);

  return songWithArtist;
}