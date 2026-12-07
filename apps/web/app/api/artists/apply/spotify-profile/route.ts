import { NextResponse } from "next/server";
import { resolveAccountIdentity } from "@/lib/auth/resolveAccountIdentity";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const identity = await resolveAccountIdentity();
  if (identity.status !== 200) return NextResponse.json({ error: "Unauthorized" }, { status: identity.status });
  const body = await request.json().catch(() => null);
  let id: string;
  try {
    const url = new URL(typeof body?.url === "string" ? body.url : "");
    const match = url.pathname.match(/^\/(?:intl-[a-z-]+\/)?artist\/([A-Za-z0-9]{22})\/?$/);
    if (url.protocol !== "https:" || url.hostname !== "open.spotify.com" || !match) throw new Error("Invalid artist URL");
    id = match[1];
  } catch {
    return NextResponse.json({ error: "Enter a valid Spotify artist link" }, { status: 400 });
  }
  const artistUrl = "https://open.spotify.com/artist/" + id;
  try {
    const endpoint = new URL("https://open.spotify.com/oembed");
    endpoint.searchParams.set("url", artistUrl);
    const response = await fetch(endpoint, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!response.ok) throw new Error("Spotify unavailable");
    const metadata = await response.json();
    const name = typeof metadata.title === "string" ? metadata.title.trim().slice(0, 160) : "";
    if (!name) throw new Error("Missing artist name");
    let imageUrl: string | null = null;
    try {
      const image = new URL(metadata.thumbnail_url);
      if (image.protocol === "https:" && (image.hostname === "i.scdn.co" || image.hostname.endsWith(".scdn.co"))) imageUrl = image.href;
    } catch { /* Thumbnail is optional. */ }
    return NextResponse.json({ profile: { name, imageUrl, url: artistUrl } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Spotify profile lookup unavailable" }, { status: 502 });
  }
}
