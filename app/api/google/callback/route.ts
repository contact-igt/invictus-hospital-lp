import { NextResponse } from "next/server";
import { allToGoogle } from "@/lib/changes";
import { connect } from "@/lib/google";
import { later } from "@/lib/later";
import { siteUrl } from "@/lib/lead";
import { signedIn } from "@/lib/team";

export const runtime = "nodejs";
export const maxDuration = 120;
/** Google sends the owner back here. */
export async function GET(req: Request) {
  const home = siteUrl() || req.url;
  if (!signedIn(req)) return NextResponse.redirect(new URL("/team/login?next=/team/settings", home));
  const q = new URL(req.url).searchParams;
  const said = q.get("error") ? "cancelled" : await connect(q.get("code") ?? "", q.get("state") ?? "");
  if (said === "ok") later(allToGoogle);
  return NextResponse.redirect(new URL(`/team/settings?google=${said}`, home), { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
