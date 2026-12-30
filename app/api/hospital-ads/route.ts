import { NextResponse } from "next/server";
import { normaliseSite } from "@/lib/audit";
import { readAllAds, readAuditForm, text } from "@/lib/details";
import { askedOnWhatsapp, createAdsLead, updateAdsLead } from "@/lib/lead";
import { ipOf, limiter } from "@/lib/limit";
import { newId } from "@/lib/store";
import { adsCookie, adsLead, startVisit } from "@/lib/visit";

export const runtime = "nodejs";
export const maxDuration = 60;
const tooMany = limiter(10, 60);
const say = (body: object, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

/** The form on /hospital-ads. Sending it again changes the same lead. `{ asked: true }` notes that the visitor chose WhatsApp. */
export async function POST(req: Request) {
  const body: Record<string, unknown> = Object(await req.json().catch(() => null));
  const known = await adsLead(req.headers.get("cookie"));
  if (body.asked === true) {
    if (known) await askedOnWhatsapp(known.id);
    return say({ ok: !!known });
  }
  if (text(body.company_fax, 50)) return say({ error: "Please fill in the form again." }, 400);
  const read = readAuditForm(body);
  if ("problems" in read) return say({ problems: read.problems }, 400);
  if (tooMany(ipOf(req.headers))) return say({ error: "Please message us on WhatsApp instead." }, 429);
  const lead = { ...read.details, website: read.details.website ? normaliseSite(read.details.website) : "", ...readAllAds(body) };
  try {
    if (known) {
      await updateAdsLead(known.id, lead);
      return say({ created: false });
    }
    const made = await createAdsLead(lead), visit = newId();
    if (made && (await startVisit(visit, made.id))) return say({ created: true }, 200, { "set-cookie": adsCookie(visit, req) });
  } catch (e) {
    console.error("Ads audit form", e instanceof Error ? e.message : e);
  }
  return say({ error: "Your details weren’t saved. Please try again, or message us on WhatsApp." }, 503);
}
