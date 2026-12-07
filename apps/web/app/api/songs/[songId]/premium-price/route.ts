import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ songId: string }> }) {
  const { songId } = await params;
  const { data, error } = await supabaseServer.from("songs").select("premium_price_cents").eq("id", songId).eq("status", "published").eq("license_type", "premium").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Price unavailable" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
