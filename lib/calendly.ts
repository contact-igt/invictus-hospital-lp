// Calendly, behind our own booking page. The token and event type never leave the server.
// Works on Calendly's Free plan, which allows 5 bookings a day this way. Paid plans allow more.
import type { Booking, LeadRecord } from "./lead";
import { addMonths, CHENNAI, monthStart } from "./times";

const API = () => (process.env.CALENDLY_API_URL || "https://api.calendly.com").replace(/\/+$/, "");
const settings = () => {
  const token = process.env.CALENDLY_TOKEN;
  const type = process.env.CALENDLY_EVENT_TYPE;
  return token && type ? { token, type: /^https?:/.test(type) ? type : `https://api.calendly.com/event_types/${type}` } : null;
};
export const calendlyReady = () => settings() !== null;

/** `taken`: someone else has that time. `unsure`: no clear answer, so it may have been booked. `down`: it wasn't booked. */
export class CalendlyError extends Error {
  constructor(public kind: "taken" | "unsure" | "down", message: string) {
    super(message);
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const s = settings();
  if (!s) throw new CalendlyError("down", "Calendly isn’t set up");
  let res: Response;
  try {
    // Addresses from Calendly's answers are reduced to their path, so the token only ever goes to Calendly.
    res = await fetch(`${API()}${path}`, {
      method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(body ? 20_000 : 10_000),
      headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CalendlyError(body ? "unsure" : "down", "Calendly didn’t answer");
  }
  const said = await res.json().catch(() => null);
  if (!res.ok) throw new CalendlyError(body && res.status >= 500 ? "unsure" : "down", `Calendly answered ${res.status}: ${String(said?.message ?? "").slice(0, 200)}`);
  if (!said) throw new CalendlyError(body ? "unsure" : "down", "Calendly’s answer couldn’t be read");
  return said as T;
}
const pathOf = (uri: string) => new URL(uri).pathname;

let cache = new Map<string, { at: number; times: string[] }>();
export const forgetTimes = () => void (cache = new Map());

/** Free start times in one Chennai calendar month, straight from Calendly. */
export async function freeTimes(month: string, fresh = false): Promise<string[]> {
  const held = cache.get(month);
  if (held && !fresh && Date.now() - held.at < 45_000) return held.times;
  const from = new Date(Math.max(monthStart(month).getTime(), Date.now() + 60_000));
  const to = monthStart(addMonths(month, 1));
  if (from >= to) return [];
  const q = new URLSearchParams({ event_type: settings()?.type ?? "", start_time: from.toISOString(), end_time: to.toISOString() });
  const { collection } = await call<{ collection: { status: string; start_time: string }[] }>(`/event_type_available_times?${q}`);
  const times = collection.filter((t) => t.status === "available").map((t) => new Date(t.start_time).toISOString()).sort();
  cache.set(month, { at: Date.now(), times });
  return times;
}

type EventType = { duration: number; pooling_type?: string | null; locations?: { kind: string }[] | null; custom_questions?: { name: string; position: number; enabled: boolean; required: boolean }[] };
type Invitee = { uri: string; event: string; status: string; reschedule_url: string; rescheduled?: boolean; new_invitee?: string | null };
type Event = { start_time: string; end_time: string; status: string; location?: { type?: string } | null };

async function toBooking(i: Invitee, guess?: { start: string; minutes: number; meet: boolean }): Promise<Booking> {
  const e = await call<{ resource: Event }>(pathOf(i.event)).then((r) => r.resource, () => null);
  if (!e && !guess) throw new CalendlyError("down", "The booking couldn’t be read");
  return {
    start: e ? new Date(e.start_time).toISOString() : guess!.start,
    end: e ? new Date(e.end_time).toISOString() : new Date(Date.parse(guess!.start) + guess!.minutes * 60_000).toISOString(),
    invitee: i.uri, event: i.event, reschedule: i.reschedule_url,
    meet: e?.location ? e.location.type === "google_conference" : (guess?.meet ?? false),
  };
}

/** Books the time. Returns only after Calendly confirms. */
export async function book(r: LeadRecord, start: string, note: string, zone: string): Promise<Booking> {
  const { lead } = r;
  const type = (await call<{ resource: EventType }>(pathOf(settings()?.type ?? "https://x/"))).resource;
  const answers = (type.custom_questions ?? []).filter((q) => q.enabled).flatMap((q) => {
    const answer = /phone|whatsapp|mobile/i.test(q.name) ? lead.phone : /website|url|site/i.test(q.name) ? lead.website : /business|company|organi[sz]ation|hospital/i.test(q.name) ? lead.hospital : note || (q.required ? "Nothing added" : "");
    return answer ? [{ question: q.name, answer, position: q.position }] : [];
  });
  const kinds = type.locations?.map((l) => l.kind);
  let meet = type.pooling_type !== "round_robin" && (!kinds || kinds.includes("google_conference"));
  const send = () =>
    call<{ resource: Invitee }>("/invitees", {
      event_type: settings()?.type, start_time: start,
      invitee: { name: lead.name, email: lead.email, timezone: zone },
      ...(meet ? { location: { kind: "google_conference" } } : {}),
      ...(answers.length ? { questions_and_answers: answers } : {}),
    });
  try {
    const made = await send().catch((e) => {
      if (!(e instanceof CalendlyError) || e.kind !== "down" || !meet || !/location/i.test(e.message)) throw e;
      meet = false; // this event type isn't held on Google Meet
      return send();
    });
    forgetTimes();
    if (made.resource?.status !== "active") throw new CalendlyError("unsure", "Calendly didn’t confirm the booking");
    return await toBooking(made.resource, { start, minutes: type.duration || 30, meet });
  } catch (e) {
    // Calendly has no clear message for a time that was just taken, so look at the free times again.
    if (e instanceof CalendlyError && e.kind === "down") {
      const month = new Date(Date.parse(start) + 330 * 60_000).toISOString().slice(0, 7);
      const free = await freeTimes(month, true).catch(() => null);
      if (free && !free.includes(start)) throw new CalendlyError("taken", "That time was just taken");
    }
    throw e;
  }
}

/** Follows a booking to its latest time, in case the visitor moved it. Null when it was cancelled or can't be read. */
export async function latest(invitee: string): Promise<Booking | null> {
  if (!/^https:\/\/api\.calendly\.com\/scheduled_events\/[\w-]+\/invitees\/[\w-]+$/.test(invitee)) return null;
  for (let hop = 0, uri = invitee; hop < 6; hop++) {
    const i = (await call<{ resource: Invitee }>(pathOf(uri))).resource;
    if (i.status === "active") return toBooking(i);
    if (!i.rescheduled || !i.new_invitee) return null;
    uri = i.new_invitee;
  }
  return null;
}

/** Your public Calendly page, used only when the free times can't be read. */
export function widgetLink(): string | null {
  const link = process.env.CALENDLY_LINK ?? "";
  return /^https:\/\/calendly\.com\/[\w-]+(?:\/[\w-]+)*$/.test(link) ? link : null;
}
export const zoneOr = (v: unknown): string => {
  try {
    if (typeof v !== "string" || v.length > 60) return CHENNAI;
    new Intl.DateTimeFormat("en", { timeZone: v });
    return v;
  } catch {
    return CHENNAI;
  }
};
