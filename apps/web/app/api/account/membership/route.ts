import { resolveAccountIdentity } from "@/lib/auth/resolveAccountIdentity";
import { NextResponse } from "next/server";
import { ensureMembership, formatMembershipStatus, formatPlanLabel } from "@/lib/account";

import { supabaseServer } from "@/lib/supabaseServer";

export async function GET(request: Request) {
  const identity = await resolveAccountIdentity();
  const { userId, user } = identity;
  if (!userId) return NextResponse.json({ error: identity.error }, { status: identity.status });

  try {
    if (new URL(request.url).searchParams.get("existing") === "1") {
      const { data, error } = await supabaseServer
        .from("user_memberships")
        .select("plan_key, status, current_period_end")
        .eq("clerk_user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return NextResponse.json({ membership: data }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const membership = await ensureMembership(userId, user);
    return NextResponse.json({
      membership,
      display: {
        plan_label: formatPlanLabel(membership.plan_key),
        status_label: formatMembershipStatus(membership.status),
        renewal_label: membership.current_period_end
          ? new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric" }).format(new Date(membership.current_period_end))
          : membership.status === "lifetime"
            ? "No renewal"
            : "Not scheduled",
        downloads_label: membership.download_limit == null ? "Unlimited" : `${membership.downloads_used}/${membership.download_limit}`,
      },
    });
  } catch (error) {
    console.error("Failed to load membership:", error);
    return NextResponse.json({ error: "Failed to load membership" }, { status: 500 });
  }
}
