import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const releases = await supabaseServer
      .from("artist_releases")
      .select("id, title, cover_image_url")
      .eq("status", "published")
      .eq("release_type", "album")
      .not("cover_image_url", "is", null)
      .order("id", { ascending: true })
      .limit(200);
    if (releases.error) throw releases.error;
    const albums = (releases.data ?? []).filter(album => album.title && album.cover_image_url);
    if (!albums.length) return NextResponse.json([]);

    const links = await supabaseServer
      .from("artist_release_artists")
      .select("release_id, artist_id, position")
      .in("release_id", albums.map(album => album.id))
      .order("position", { ascending: true })
      .order("artist_id", { ascending: true });
    if (links.error) throw links.error;
    const artistIds = [...new Set((links.data ?? []).map(link => link.artist_id))];
    if (!artistIds.length) return NextResponse.json([]);

    const artists = await supabaseServer
      .from("artists")
      .select("id, slug, name")
      .eq("status", "approved")
      .in("id", artistIds);
    if (artists.error) throw artists.error;
    const byId = new Map((artists.data ?? []).filter(artist => artist.slug && artist.name).map(artist => [artist.id, artist]));
    const artistByAlbum = new Map<string, { slug: string; name: string }>();
    for (const link of links.data ?? []) {
      const artist = byId.get(link.artist_id);
      if (artist?.slug && artist.name && !artistByAlbum.has(link.release_id)) {
        artistByAlbum.set(link.release_id, { slug: artist.slug, name: artist.name });
      }
    }
    return NextResponse.json(albums.flatMap(album => {
      const artist = artistByAlbum.get(album.id);
      if (!artist) return [];
      return [{
        kind: "Album",
        title: album.title,
        href: `/artists/${encodeURIComponent(artist.slug)}/albums/${encodeURIComponent(album.id)}`,
        image: album.cover_image_url,
        subtitle: artist.name,
      }];
    }));
  } catch (error) {
    console.error("Explore album lookup failed:", error);
    return NextResponse.json({ error: "Unable to load albums" }, { status: 500 });
  }
}
