import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

type RouteContext = {
  params: Promise<{ playlistId: string }> | { playlistId: string };
};

export async function GET(_req: Request, context: RouteContext) {
  try {
    const { playlistId } = await context.params;
    const { data: playlistSongs, error: playlistSongsError } = await supabaseServer
      .from("curated_playlist_songs")
      .select("song_id")
      .eq("curated_playlist_id", playlistId);
    if (playlistSongsError) throw playlistSongsError;

    const songIds = [...new Set((playlistSongs ?? []).map((song) => song.song_id).filter(Boolean))];
    if (!songIds.length) return NextResponse.json([]);

    const { data: links, error: linksError } = await supabaseServer
      .from("song_artists")
      .select("song_id, artist_id")
      .in("song_id", songIds);
    if (linksError) throw linksError;

    const tracksByArtist = new Map<string, Set<string>>();
    for (const link of links ?? []) {
      const tracks = tracksByArtist.get(link.artist_id) ?? new Set<string>();
      tracks.add(link.song_id);
      tracksByArtist.set(link.artist_id, tracks);
    }
    const artistIds = [...tracksByArtist.keys()];
    if (!artistIds.length) return NextResponse.json([]);

    const { data: artists, error: artistsError } = await supabaseServer
      .from("artists")
      .select("id, name, slug, profile_image_url, hero_image_url")
      .eq("status", "approved")
      .in("id", artistIds);
    if (artistsError) throw artistsError;

    return NextResponse.json(
      (artists ?? [])
        .filter((artist) => artist.name && artist.slug)
        .map((artist) => ({
          id: artist.id,
          name: artist.name,
          slug: artist.slug,
          image: artist.profile_image_url || artist.hero_image_url || null,
          trackCount: tracksByArtist.get(artist.id)?.size ?? 0,
        }))
        .sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name))
        .slice(0, 3),
    );
  } catch (error) {
    console.error("Playlist featured artists lookup failed:", error);
    return NextResponse.json({ error: "Unable to load featured artists" }, { status: 500 });
  }
}
