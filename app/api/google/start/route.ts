import { NextResponse } from "next/server";
import { connectUrl, googleReady } from "@/lib/google";
import { siteUrl } from "@/lib/lead";
import { signedIn } from "@/lib/team";

export const runtime = "nodejs";
/** Sends the signed-in owner to Google's own sign-in page. */
export async function GET(req: Request) {
  if (!signedIn(req)) return NextResponse.redirect(new URL("/team/login?next=/team/settings", siteUrl() || req.url));
  if (!googleReady() || !siteUrl()) return NextResponse.redirect(new URL("/team/settings?google=setup", siteUrl() || req.url));
  return NextResponse.redirect(connectUrl(), { headers: { "cache-control": "no-store" } });
}
