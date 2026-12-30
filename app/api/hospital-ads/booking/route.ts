import { NextResponse } from "next/server";
import { CalendlyError, zoneOr } from "@/lib/calendly";
import { text } from "@/lib/details";
import { readLead } from "@/lib/lead";
import { ipOf, limiter } from "@/lib/limit";
import { bookingBy, visitorPicks, visitorRepicks } from "@/lib/slots";
import { adsLead, callFor } from "@/lib/visit";

export const runtime = "nodejs";
export const maxDuration = 120;
const tooMany = limiter(20, 60);
const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** The visitor's call as it is now. The page asks again after booking, to see whether the email went out. */
export async function GET(req: Request) {
  const r = await adsLead(req.headers.get("cookie"));
  return r ? say({ booked: callFor(r) }) : say({ error: "details" }, 401);
}

/** Books a time. With `move` it changes the time of the call they already have. */
export async function POST(req: Request) {
  const record = await adsLead(req.headers.get("cookie"));
  if (!record) return say({ error: "details" }, 401);
  const body: Record<string, unknown> = Object(await req.json().catch(() => null));
  const start = text(body.start, 40);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(start) || !(Date.parse(start) > Date.now())) return say({ error: "Pick a time first." }, 400);
  if (tooMany(ipOf(req.headers)) || !(await bookingBy("ads"))) return say({ error: "down" }, 503);
  let made = false; // false when the call was already there, such as after a double tap
  try {
    const zone = zoneOr(body.zone);
    if (body.move === true) await visitorRepicks(record.id, "ads", start, zone);
    else ({ made } = await visitorPicks(record.id, "ads", start, undefined, zone));
    const r = await readLead(record.id), booked = r && callFor(r);
    return booked ? say({ booked, made }) : say({ error: "down" }, 502);
  } catch (e) {
    console.error("Ads audit booking", e instanceof Error ? e.message : e);
    const kind = e instanceof CalendlyError ? e.kind : "down";
    return say({ error: kind }, kind === "taken" ? 409 : 502);
  }
}
