import { NextResponse } from "next/server";
import { resolveAccountOwner } from "@/lib/auth/resolveAccountOwner";
import { supabaseServer } from "@/lib/supabaseServer";

const fields = "id,song_id,song_title,artist_name,cover_url,scope,plan_key,license_label,issued_at";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  const owner = await resolveAccountOwner();
  if (owner.status !== 200) return reply({ error: owner.error }, owner.status);
  const { data, error } = await supabaseServer.from("account_song_licenses")
    .select(fields).eq("clerk_user_id", owner.userId).order("issued_at", { ascending: false });
  if (error) return reply({ error: "Unable to load licenses." }, 500);
  return reply({ licenses: data });
}

export async function POST(request: Request) {
  const owner = await resolveAccountOwner();
  if (owner.status !== 200) return reply({ error: owner.error }, owner.status);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Invalid request." }, 400);
  const body = await request.json().catch(() => null);
  const songId = body?.songId;
  if (typeof songId !== "string" || !uuid.test(songId)) return reply({ error: "Invalid song." }, 400);

  const { data: existing, error: lookupError } = await supabaseServer.from("account_song_licenses")
    .select(fields).eq("clerk_user_id", owner.userId).eq("song_id", songId).maybeSingle();
  if (lookupError) return reply({ error: "Unable to check existing license." }, 500);
  if (existing) return reply({ license: existing });

  const { data: membership, error: membershipError } = await supabaseServer.from("user_memberships")
    .select("plan_key,status,current_period_end,license_label").eq("clerk_user_id", owner.userId).maybeSingle();
  if (membershipError) return reply({ error: "Unable to check membership." }, 500);
  const eligible = membership && ["starter", "studio", "enterprise", "lifetime"].includes(membership.plan_key) &&
    (membership.status === "lifetime" || (membership.status === "active" &&
      (!membership.current_period_end || Date.parse(membership.current_period_end) > Date.now())));
  if (!eligible) return reply({ error: "An active membership is required." }, 403);

  const { data: song, error: songError } = await supabaseServer.from("songs")
    .select("id,title,artist,cover_url,license_type,status").eq("id", songId).maybeSingle();
  if (songError) return reply({ error: "Unable to check song eligibility." }, 500);
  if (!song || song.status !== "published" || song.license_type !== "standard") return reply({ error: "This song requires a licensing enquiry." }, 422);

  const { error: insertError } = await supabaseServer.from("account_song_licenses").insert({
    clerk_user_id: owner.userId, song_id: song.id, song_title: song.title, artist_name: song.artist,
    cover_url: song.cover_url, plan_key: membership.plan_key, license_label: membership.license_label,
  });
  if (insertError && insertError.code !== "23505") return reply({ error: "Unable to generate license." }, 500);
  const { data: license, error: readError } = await supabaseServer.from("account_song_licenses")
    .select(fields).eq("clerk_user_id", owner.userId).eq("song_id", songId).single();
  if (readError || !license) return reply({ error: "Unable to retrieve license." }, 500);
  return reply({ license });
}
