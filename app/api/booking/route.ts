import { NextResponse } from "next/server";
import { book, calendlyReady, CalendlyError, freeTimes, latest, zoneOr } from "@/lib/calendly";
import { text } from "@/lib/details";
import { setStatus, type Booking } from "@/lib/lead";
import { ipOf, limiter } from "@/lib/limit";
import { once } from "@/lib/store";
import { addMonths, dayKey, isMonth } from "@/lib/times";
import { visitLead, visitToken } from "@/lib/visit";

export const runtime = "nodejs";
export const maxDuration = 60;
const lookingTooMuch = limiter(60, 5);

export type Booked = Pick<Booking, "start" | "end" | "reschedule" | "meet">;
const forVisitor = ({ start, end, reschedule, meet }: Booking): Booked => ({ start, end, reschedule: /^https:\/\/calendly\.com\//.test(reschedule) ? reschedule : "", meet });
const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** Free times for one month. Empty means Calendly has none, an error means we don't know. */
export async function GET(req: Request) {
  const month = new URL(req.url).searchParams.get("month");
  const now = dayKey(new Date().toISOString()).slice(0, 7);
  if (!isMonth(month) || month < now || month > addMonths(now, 6)) return say({ error: "Unknown month" }, 400);
  if (!calendlyReady()) return say({ error: "down" }, 503);
  if (lookingTooMuch(ipOf(req.headers))) return say({ error: "down" }, 429);
  try {
    return say({ times: await freeTimes(month) });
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
    const booking = calendlyReady() ? await latest(body.widget).catch(() => null) : null;
    await setStatus(record, "booked", booking ? { booking } : {});
    return say({ booked: booking ? forVisitor(booking) : null });
  }

  const start = text(body.start, 40);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(start) || !(Date.parse(start) > Date.now())) return say({ error: "Pick a time first." }, 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  try {
    const result = await once(`lock-${record.id}`, async () => {
      const now = (await visitLead(token)) ?? record;
      if (now.booking) return now.booking; // already booked in another tab
      const booking = await book(now, start, note, zoneOr(body.zone));
      await setStatus(now, "booked", { booking, note: note || undefined });
      return booking;
    });
    if (result === "busy") return say({ error: "busy" }, 409);
    return say({ booked: forVisitor(result) });
  } catch (e) {
    console.error("Booking", e instanceof Error ? e.message : e);
    const kind = e instanceof CalendlyError ? e.kind : "down";
    return say({ error: kind }, kind === "taken" ? 409 : 502);
  }
}
