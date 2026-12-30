// Where visitors' free times come from, and how their time is booked.
// Calendly is used when it is set up. Without it, both come straight from the owner's Google Calendar:
// the call hours from the panel, minus everything Google shows as busy, minus the calls the panel knows about.
import { book, calendlyReady, CalendlyError, freeTimes } from "./calendly";
import { googleFailed, shownRows, visitorBooks, visitorCant, visitorMoves } from "./changes";
import { blocked, clash, isDayOff, liveCall, startsOn, takenBy, type Booking, type Call, type LeadType, type Row, type Settings } from "./crm";
import { busyTimes, eventFor, eventId, forgetBusy, googleLink, googleReady, putEvent, removeEvent, type Busy } from "./google";
import { pace, pause } from "./later";
import type { LeadRecord } from "./lead";
import { panelSettings } from "./settings";
import { inTurn, newId } from "./store";
import { addMonths, dayKey, istTime, monthDays, monthStart } from "./times";

/** Nobody can book a call that starts sooner than this, or further away than this. */
const NOTICE = 2 * 3_600_000, AHEAD = 60 * 86_400_000;

/** Null when visitors can't pick a time at all. */
export async function bookingBy(type: LeadType): Promise<"calendly" | "google" | null> {
  if (calendlyReady(type)) return "calendly";
  const link = googleReady() ? await googleLink() : null;
  return link && !link.broken ? "google" : null;
}

type Known = { rows: Row[]; s: Settings; busy: Busy[] };
async function known(month: string, fresh: boolean): Promise<Known> {
  const [rows, s, busy] = await Promise.all([shownRows(), panelSettings(), busyTimes(monthStart(month).toISOString(), monthStart(addMonths(month, 1)).toISOString(), fresh)]);
  // Our own calls count by what the panel says. Google may still show one at its old time.
  const ours = new Set(rows.flatMap((r) => r.calls.map((c) => eventId(c.id))));
  return { rows, s, busy: busy.filter((b) => !ours.has(b.id)) };
}
function open({ rows, s, busy }: Known, start: string, except?: string, now = Date.now()): boolean {
  const from = Date.parse(start), to = from + s.len * 60_000;
  return from >= now + NOTICE && from <= now + AHEAD && !blocked(s, takenBy(rows), { start, who: s.team[0].name, except, now }) && !busy.some((b) => Date.parse(b.start) < to && Date.parse(b.end) > from);
}

/** Free start times in one Chennai calendar month. */
export async function visitorTimes(month: string, type: LeadType): Promise<string[]> {
  if ((await bookingBy(type)) !== "google") {
    const [times, cant] = await Promise.all([freeTimes(month, false, type), visitorCant()]);
    return times.filter((t) => !cant(t));
  }
  try {
    const k = await known(month, false);
    return monthDays(month).flatMap((d) => (d ? startsOn(k.s, d).map((t) => istTime(d, t)) : [])).filter((t) => open(k, t));
  } catch (e) {
    await googleFailed(e);
    throw e;
  }
}

/** Start times in one Chennai month that a real call already holds. The owner's own events are never in here, those times are just left out. */
export async function visitorBooked(month: string, free: string[]): Promise<string[]> {
  const [rows, s] = await Promise.all([shownRows(), panelSettings()]), taken = takenBy(rows), now = Date.now();
  return monthDays(month).flatMap((d) => (d && !isDayOff(s, d) ? startsOn(s, d).map((t) => istTime(d, t)) : []))
    .filter((t) => Date.parse(t) >= now + NOTICE && Date.parse(t) <= now + AHEAD && !free.includes(t) && !!clash(taken, t, s.len, s.team[0].name));
}

const down = (e: unknown) => (e instanceof CalendlyError ? e : new CalendlyError("down", e instanceof Error ? e.message : "Google Calendar didn’t answer."));
/** One booking at a time, so two visitors can't both get the same time. If it can't be finished, `back` puts Google as it was. */
async function own<T>(job: (back: (undo: () => Promise<unknown>) => void) => Promise<T>): Promise<T> {
  const done = await inTurn("lock-calls", async () => {
    let undo: (() => Promise<unknown>) | undefined;
    try {
      return await job((u) => (undo = u));
    } catch (e) {
      await googleFailed(e);
      await undo?.().catch(() => console.error("Google Calendar may still show a call that wasn’t booked"));
      throw down(e);
    } finally {
      forgetBusy();
    }
  });
  if (done === "busy") throw new CalendlyError("down", "Another call is being saved");
  return done;
}
async function mustBeOpen(start: string, except?: string): Promise<Settings> {
  const k = await known(dayKey(start).slice(0, 7), true);
  if (!open(k, start, except)) throw new CalendlyError("taken", "That time isn’t free");
  return k.s;
}
/** Puts the call in Google Calendar. Google sends the visitor the invitation, or the new time. */
async function put(r: LeadRecord, c: Call, s: Settings): Promise<Booking> {
  const id = eventId(c.id), { event, sum } = eventFor(r, c, s), meet = c.how === "meet";
  const join = (await putEvent(id, event, meet, !!c.join, () => pause(pace.link), !!c.invite)) ?? (meet ? c.join : undefined);
  // Without its Meet link the event isn't finished, so it is tried again after this.
  return { start: c.start, end: c.end, invitee: "", event: "", reschedule: "", meet, join, own: { id: c.id, google: { id, sum, start: c.start, ok: !meet || !!join } } };
}
const endOf = (start: string, s: Settings) => new Date(Date.parse(start) + s.len * 60_000).toISOString();

/** The visitor books a time. Comes back only once Calendly or Google has it. `made` is false when the call was already there, such as after a double tap. */
export async function visitorPicks(id: string, type: LeadType, start: string, note: string | undefined, zone: string): Promise<{ booking: Booking | null; made: boolean }> {
  let made = false;
  if ((await bookingBy(type)) !== "google") {
    const booking = await visitorBooks(id, async (r) => {
      if ((await visitorCant())(start)) throw new CalendlyError("taken", "The team has that time");
      const b = await book(r, start, note ?? "", zone);
      made = true;
      return b;
    }, note);
    return { booking, made };
  }
  const booking = await own((back) => visitorBooks(id, async (r) => {
    const s = await mustBeOpen(start);
    const c: Call = { id: newId(), start, end: endOf(start, s), how: "meet", who: s.team[0].name, state: "up", rev: 1, invite: true };
    back(() => removeEvent(eventId(c.id), true));
    const b = await put(r, c, s);
    made = true;
    return b;
  }, note));
  return { booking, made };
}
/** The visitor picks another time for the call they have. If anything goes wrong, the old time stands. */
export async function visitorRepicks(id: string, type: LeadType, start: string, zone: string): Promise<void> {
  if ((await bookingBy(type)) !== "google") {
    await visitorMoves(id, start, async (r, how) => {
      if ((await visitorCant())(start)) throw new CalendlyError("taken", "The team has that time");
      return book(r, start, r.note ?? "", zone, how);
    });
    return;
  }
  await own((back) => visitorMoves(id, start, async (r) => {
    const c = liveCall(r);
    if (!c || c.calendly) throw new CalendlyError("down", "This call is in Calendly, which isn’t connected");
    const s = await mustBeOpen(start, c.id);
    back(() => put(r, c, s));
    return put(r, { ...c, start, end: endOf(start, s) }, s);
  }));
}
