import { NextResponse } from "next/server";
import { resolveAccountOwner } from "@/lib/auth/resolveAccountOwner";
import { supabaseServer } from "@/lib/supabaseServer";
import { createLicensePdf } from "@/lib/licenses/createLicensePdf";
import { currentUser } from "@clerk/nextjs/server";

export const runtime = "nodejs";

const fields = "id,song_id,song_title,artist_name,cover_url,scope,plan_key,license_label,issued_at";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const owner = await resolveAccountOwner();
  if (owner.status !== 200) return reply({ error: owner.error }, owner.status);
  const downloadId = new URL(request.url).searchParams.get("download");
  if (downloadId !== null) {
    if (!uuid.test(downloadId)) return reply({ error: "Invalid license reference." }, 400);
    const { data: license, error } = await supabaseServer.from("account_song_licenses")
      .select(fields).eq("clerk_user_id", owner.userId).eq("id", downloadId).maybeSingle();
    if (error) return reply({ error: "Unable to retrieve license." }, 500);
    if (!license) return reply({ error: "License not found." }, 404);
    try {
      let holder = owner.profileIdentity?.primaryEmailAddress.emailAddress;
      if (!owner.supabaseUserId) {
        const user = await currentUser();
        if (user?.id === owner.userId) holder = user.primaryEmailAddress?.emailAddress;
      }
      const pdf = await createLicensePdf(license, holder || "Account " + owner.userId);
      return new Response(new Uint8Array(pdf), { headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="audioflume-license-${license.id}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      } });
    } catch (error) {
      console.error("License PDF generation failed", error);
      return reply({ error: "Unable to generate PDF." }, 500);
    }
  }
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
