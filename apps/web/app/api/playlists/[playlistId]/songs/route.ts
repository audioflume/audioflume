import { resolveAccountOwner } from "@/lib/auth/resolveAccountOwner";
import { NextResponse } from "next/server";
import { attachPrimaryArtistProfiles } from "@/lib/songs";
import { supabaseServer } from "@/lib/supabaseServer";
import type { Song } from "@/lib/types";

type RouteContext = {
  params: Promise<{ playlistId: string }> | { playlistId: string };
};

type StemItem = {
  name: string;
  url: string;
};

type PlaylistSongRow = {
  id: number;
  playlist_id: number;
  song_id: string;
  position: number;
  created_at: string;
};

type SupabaseSongRow = {
  id: string | number;
  title: string | null;
  artist: string | null;
  audio_url: string | null;
  cover_url: string | null;
  stems: string | null;
  waveform_peaks: string | null;
  duration: number | null;
  key: string | null;
  bpm: number | null;
  genres: string[] | null;
  moods: string[] | null;
  regions: string[] | null;
  download_count: number | null;
  instruments: string[] | null;
  builds: string[] | null;
  vocals: string[] | null;
  instrumental: boolean | null;
  ai_generated: boolean | null;
  license_type: "standard" | "premium" | null;
  premium_price_cents: number | null;
  edit_points: string | null;
};

type PlaylistSong = Song & {
  playlist_song_id: number;
  playlist_id: number;
  song_id: string;
  position: number;
  created_at: string;
};

const PLAYLIST_SONG_SELECT =
  "id, playlist_id, song_id, position, created_at";
const SONG_SELECT =
  "id, title, artist, audio_url, cover_url, stems, waveform_peaks, duration, key, bpm, genres, moods, regions, download_count, instruments, builds, vocals, instrumental, ai_generated, license_type, premium_price_cents, edit_points";

async function verifyPlaylistOwner(playlistId: string, userId: string) {
  const { data, error } = await supabaseServer
    .from("playlists")
    .select("id")
    .eq("id", playlistId)
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("verifyPlaylistOwner error:", error);
    return false;
  }

  return data !== null;
}

async function verifySongExists(songId: string) {
  const { data, error } = await supabaseServer
    .from("songs")
    .select("id")
    .eq("id", songId)
    .maybeSingle();

  if (error || !data) return false;

  return true;
}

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

function normalizeSongRow(row: SupabaseSongRow): Song {
  return {
    id: String(row.id),
    title: String(row.title || ""),
    artist: String(row.artist || ""),
    audioUrl: String(row.audio_url || ""),
    playbackUrl: String(row.audio_url || ""),
    hlsUrl: "",
    coverArt: row.cover_url ? String(row.cover_url) : null,
    stems: parseStems(row.stems),
    waveformPeaks: String(row.waveform_peaks || "[]"),
    duration: Number(row.duration || 0),
    key: String(row.key || ""),
    bpm: Number(row.bpm || 0),
    genres: Array.isArray(row.genres) ? row.genres : [],
    moods: Array.isArray(row.moods) ? row.moods : [],
    regions: Array.isArray(row.regions) ? row.regions : [],
    downloadCount: Number(row.download_count || 0),
    instruments: Array.isArray(row.instruments) ? row.instruments : [],
    builds: Array.isArray(row.builds) ? row.builds : [],
    vocals: Array.isArray(row.vocals) ? row.vocals : [],
    instrumental: Boolean(row.instrumental),
    aiGenerated: Boolean(row.ai_generated),
    licenseType: row.license_type === "premium" ? "premium" : "standard",
    premiumPriceCents: row.license_type === "premium" && typeof row.premium_price_cents === "number" && row.premium_price_cents > 0 ? row.premium_price_cents : null,
    editPoints: String(row.edit_points || '{"markers":[],"ranges":[]}'),
  };
}

function mergePlaylistSong(
  playlistSong: PlaylistSongRow,
  song: Song,
): PlaylistSong {
  return {
    ...song,
    playlist_song_id: playlistSong.id,
    playlist_id: playlistSong.playlist_id,
    song_id: playlistSong.song_id,
    position: playlistSong.position,
    created_at: playlistSong.created_at,
  };
}

export async function GET(_req: Request, context: RouteContext) {
  const account = await resolveAccountOwner();
  const { userId } = account;

  if (!userId) {
    return NextResponse.json({ error: account.error }, { status: account.status });
  }

  try {
    const { playlistId } = await context.params;
    const [ownershipResult, playlistSongsResult] = await Promise.all([
      supabaseServer
        .from("playlists")
        .select("id")
        .eq("id", playlistId)
        .eq("clerk_user_id", userId)
        .maybeSingle(),
      supabaseServer
        .from("playlist_songs")
        .select(PLAYLIST_SONG_SELECT)
        .eq("playlist_id", playlistId)
        .order("position", { ascending: true }),
    ]);

    if (ownershipResult.error) throw ownershipResult.error;

    if (!ownershipResult.data) {
      return NextResponse.json(
        { error: `Playlist ${playlistId} not found for user` },
        { status: 404 },
      );
    }

    if (playlistSongsResult.error) throw playlistSongsResult.error;

    const rows = (playlistSongsResult.data ?? []) as PlaylistSongRow[];

    if (!rows.length) return NextResponse.json([]);

    const songIds = [
      ...new Set(rows.map((row) => row.song_id).filter(Boolean)),
    ];

    if (!songIds.length) return NextResponse.json([]);

    // songs.id is stored as text (Airtable rec IDs) — use filter on cast to avoid
    // uuid type mismatch when song_id contains Airtable record IDs like "recXXX"
    const { data: songs, error: songsError } = await supabaseServer
      .from("songs")
      .select(SONG_SELECT)
      .filter("id", "in", `(${songIds.map((id) => `"${id}"`).join(",")})`);

    if (songsError) throw songsError;

    const normalizedSongs = await attachPrimaryArtistProfiles(
      ((songs ?? []) as SupabaseSongRow[]).map(normalizeSongRow),
    );

    const songsById = new Map(
      normalizedSongs.map((song) => [String(song.id), song]),
    );

    const playlistSongResults = rows
      .map((playlistSong) => {
        const song = songsById.get(playlistSong.song_id);
        if (!song) return null;
        return mergePlaylistSong(playlistSong, song);
      })
      .filter((song): song is PlaylistSong => Boolean(song));

    return NextResponse.json(playlistSongResults);
  } catch (err) {
    console.error("Failed to load playlist songs:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : JSON.stringify(err) },
      { status: 500 },
    );
  }
}

export async function POST(req: Request, context: RouteContext) {
  const account = await resolveAccountOwner();
  const { userId } = account;

  if (!userId) {
    return NextResponse.json({ error: account.error }, { status: account.status });
  }

  try {
    const { playlistId } = await context.params;
    const body = await req.json();

    const requestedSongs: Array<{ song_id: string; position: number }> | null = Array.isArray(body.songs)
      ? body.songs
          .map((item: unknown, index: number) => {
            if (!item || typeof item !== "object") return null;
            const songId = (item as { song_id?: unknown }).song_id;
            if (typeof songId !== "string" || !songId.trim()) return null;

            const requestedPosition = Number(
              (item as { position?: unknown }).position,
            );

            return {
              song_id: decodeURIComponent(songId),
              position: Number.isFinite(requestedPosition)
                ? requestedPosition
                : index,
            };
          })
          .filter(
            (
              item: { song_id: string; position: number } | null,
            ): item is { song_id: string; position: number } => Boolean(item),
          )
      : null;

    const songId =
      typeof body.song_id === "string" ? decodeURIComponent(body.song_id) : "";

    if ((!requestedSongs || requestedSongs.length === 0) && !songId) {
      return NextResponse.json({ error: "Missing song_id" }, { status: 400 });
    }

    const isOwner = await verifyPlaylistOwner(playlistId, userId);

    if (!isOwner) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    if (requestedSongs && requestedSongs.length > 0) {
      const uniqueSongs = [
        ...new Map(
          requestedSongs.map((item) => [item.song_id, item]),
        ).values(),
      ];
      const requestedSongIds = uniqueSongs.map((item) => item.song_id);

      const { data: existingSongs, error: existingSongsError } =
        await supabaseServer
          .from("songs")
          .select("id")
          .filter(
            "id",
            "in",
            `(${requestedSongIds.map((id) => `"${id}"`).join(",")})`,
          );

      if (existingSongsError) throw existingSongsError;

      const existingSongIds = new Set(
        (existingSongs ?? []).map((song) => String(song.id)),
      );
      const validSongs = uniqueSongs.filter((item) =>
        existingSongIds.has(item.song_id),
      );

      if (validSongs.length !== uniqueSongs.length) {
        return NextResponse.json(
          { error: "One or more songs were not found" },
          { status: 404 },
        );
      }

      const { data: alreadyAdded, error: alreadyAddedError } =
        await supabaseServer
          .from("playlist_songs")
          .select("song_id")
          .eq("playlist_id", playlistId)
          .in("song_id", requestedSongIds);

      if (alreadyAddedError) throw alreadyAddedError;

      const alreadyAddedIds = new Set(
        (alreadyAdded ?? []).map((item) => String(item.song_id)),
      );
      const rowsToInsert = validSongs
        .filter((item) => !alreadyAddedIds.has(item.song_id))
        .map((item) => ({
          playlist_id: Number(playlistId),
          song_id: item.song_id,
          position: item.position,
        }));

      if (rowsToInsert.length === 0) {
        return NextResponse.json([]);
      }

      const { data, error } = await supabaseServer
        .from("playlist_songs")
        .insert(rowsToInsert)
        .select();

      if (error) throw error;

      return NextResponse.json(data ?? []);
    }

    const songExists = await verifySongExists(songId);

    if (!songExists) {
      return NextResponse.json({ error: "Song not found" }, { status: 404 });
    }

    const { data: existingSong, error: existingError } = await supabaseServer
      .from("playlist_songs")
      .select("*")
      .eq("playlist_id", playlistId)
      .eq("song_id", songId)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existingSong) return NextResponse.json(existingSong);

    const { data: lastSong, error: positionError } = await supabaseServer
      .from("playlist_songs")
      .select("position")
      .eq("playlist_id", playlistId)
      .order("position", { ascending: false })
      .limit(1);

    if (positionError) throw positionError;

    const nextPosition =
      lastSong?.[0]?.position != null ? lastSong[0].position + 1 : 0;

    const requestedPosition = Number(body.position);

    const { data, error } = await supabaseServer
      .from("playlist_songs")
      .insert({
        playlist_id: Number(playlistId),
        song_id: songId,
        position: Number.isFinite(requestedPosition)
          ? requestedPosition
          : nextPosition,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json(data);
  } catch (err) {
    console.error("Failed to add playlist song:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add song to playlist" },
      { status: 500 },
    );
  }
}