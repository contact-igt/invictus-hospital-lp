import { NextResponse } from "next/server";
import { CalendlyError, zoneOr } from "@/lib/calendly";
import { text } from "@/lib/details";
import { visitorBookedElsewhere } from "@/lib/changes";
import type { Booking } from "@/lib/lead";
import { ipOf, limiter } from "@/lib/limit";
import { bookingBy, visitorBooked, visitorPicks, visitorTimes } from "@/lib/slots";
import { addMonths, dayKey, isMonth } from "@/lib/times";
import { visitLead, visitToken } from "@/lib/visit";

export const runtime = "nodejs";
export const maxDuration = 120;
const lookingTooMuch = limiter(60, 5), bookingTooMuch = limiter(20, 60);

export type Booked = Pick<Booking, "start" | "end" | "reschedule" | "meet">;
const forVisitor = ({ start, end, reschedule, meet }: Booking): Booked => ({ start, end, reschedule: /^https:\/\/calendly\.com\//.test(reschedule) ? reschedule : "", meet });
const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** Free times for one month, for a website report call or, with `type=ads`, an ads audit. Empty means there are none, an error means we don't know. An ads audit also gets the times other calls hold, to show as booked. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, month = q.get("month"), type = q.get("type") === "ads" ? "ads" : "website";
  const now = dayKey(new Date().toISOString()).slice(0, 7);
  if (!isMonth(month) || month < now || month > addMonths(now, 6)) return say({ error: "Unknown month" }, 400);
  if (!(await bookingBy(type))) return say({ error: "down" }, 503);
  if (lookingTooMuch(ipOf(req.headers))) return say({ error: "down" }, 429);
  try {
    const times = await visitorTimes(month, type);
    return say(type === "ads" ? { times, booked: await visitorBooked(month, times) } : { times });
  } catch (e) {
    console.error("Free times", e instanceof Error ? e.message : e);
    return say({ error: "down" }, 502);
  }
}

export async function POST(req: Request) {
  const token = visitToken(req.headers.get("cookie"));
  const record = await visitLead(token);
  if (!record) return say({ error: "details" }, 401);
  const body: Record<string, unknown> = Object(await req.json().catch(() => null));

  // The visitor finished in Calendly's own widget. Read the time from Calendly when we can.
  if (typeof body.widget === "string") {
    const booking = await visitorBookedElsewhere(record.id, body.widget);
    return say({ booked: booking ? forVisitor(booking) : null });
  }

  const start = text(body.start, 40);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(start) || !(Date.parse(start) > Date.now())) return say({ error: "Pick a time first." }, 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  if (bookingTooMuch(ipOf(req.headers))) return say({ error: "down" }, 429);
  try {
    const { booking } = await visitorPicks(record.id, "website", start, note, zoneOr(body.zone));
    return booking ? say({ booked: forVisitor(booking) }) : say({ error: "down" }, 502);
  } catch (e) {
    console.error("Booking", e instanceof Error ? e.message : e);
    const kind = e instanceof CalendlyError ? e.kind : "down";
    return say({ error: kind }, kind === "taken" ? 409 : 502);
  }
}
