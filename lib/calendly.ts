// Calendly, behind our own booking page. The token and event type never leave the server.
// Works on Calendly's Free plan, which allows 5 bookings a day this way. Paid plans allow more.
import { createHmac, timingSafeEqual } from "node:crypto";
import { typeOf, type Booking, type How, type Lead, type LeadType } from "./crm";
import { addMonths, CHENNAI, monthStart } from "./times";

const API = () => (process.env.CALENDLY_API_URL || "https://api.calendly.com").replace(/\/+$/, "");
/** Ads audits can have an event of their own, so Calendly's emails carry the right name. Without one they use the same event. */
const settings = (of: LeadType = "website") => {
  const token = process.env.CALENDLY_TOKEN;
  const type = (of === "ads" && process.env.CALENDLY_ADS_EVENT_TYPE) || process.env.CALENDLY_EVENT_TYPE;
  return token && type ? { token, type: /^https?:/.test(type) ? type : `https://api.calendly.com/event_types/${type}` } : null;
};
export const calendlyReady = (of?: LeadType) => settings(of) !== null;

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
export async function freeTimes(month: string, fresh = false, of: LeadType = "website"): Promise<string[]> {
  const event = settings(of)?.type ?? "", key = `${event} ${month}`;
  const held = cache.get(key);
  if (held && !fresh && Date.now() - held.at < 45_000) return held.times;
  const from = new Date(Math.max(monthStart(month).getTime(), Date.now() + 60_000));
  const to = monthStart(addMonths(month, 1));
  if (from >= to) return [];
  const q = new URLSearchParams({ event_type: event, start_time: from.toISOString(), end_time: to.toISOString() });
  const { collection } = await call<{ collection: { status: string; start_time: string }[] }>(`/event_type_available_times?${q}`);
  const times = collection.filter((t) => t.status === "available").map((t) => new Date(t.start_time).toISOString()).sort();
  cache.set(key, { at: Date.now(), times });
  return times;
}

type EventType = { duration: number; pooling_type?: string | null; locations?: { kind: string }[] | null; custom_questions?: { name: string; position: number; enabled: boolean; required: boolean }[] };
type Invitee = { uri: string; event: string; status: string; reschedule_url: string; rescheduled?: boolean; new_invitee?: string | null; cancellation?: { canceled_by?: string; reason?: string | null; canceler_type?: string } | null };
type Event = { start_time: string; end_time: string; status: string; event_type?: string; location?: { type?: string; join_url?: string | null } | null; calendar_event?: { kind?: string } | null };

async function toBooking(i: Invitee, guess?: { start: string; minutes: number; meet: boolean }): Promise<Booking> {
  const e = await call<{ resource: Event }>(pathOf(i.event)).then((r) => r.resource, () => null);
  if (!e && !guess) throw new CalendlyError("down", "The booking couldn’t be read");
  return {
    start: e ? new Date(e.start_time).toISOString() : guess!.start,
    end: e ? new Date(e.end_time).toISOString() : new Date(Date.parse(guess!.start) + guess!.minutes * 60_000).toISOString(),
    invitee: i.uri, event: i.event, reschedule: i.reschedule_url,
    meet: e?.location ? e.location.type === "google_conference" : (guess?.meet ?? false),
    ...(/^https:\/\//.test(e?.location?.join_url ?? "") ? { join: e!.location!.join_url! } : {}), ...(e?.calendar_event?.kind === "google" ? { inGoogle: true } : {}),
  };
}

/** Books the time. Returns only after Calendly confirms. */
export async function book({ lead, type: of }: { lead: Lead; type?: LeadType }, start: string, note: string, zone: string, how: How = "meet"): Promise<Booking> {
  const event = settings(typeOf({ type: of }))?.type;
  const type = (await call<{ resource: EventType }>(pathOf(event ?? "https://x/"))).resource;
  const answers = (type.custom_questions ?? []).filter((q) => q.enabled).flatMap((q) => {
    const answer = /phone|whatsapp|mobile/i.test(q.name) ? lead.phone : /website|url|site/i.test(q.name) ? lead.website || (q.required ? "No website" : "") : /business|company|organi[sz]ation|hospital/i.test(q.name) ? lead.hospital : note || (q.required ? "Nothing added" : "");
    return answer ? [{ question: q.name, answer, position: q.position }] : [];
  });
  const kinds = type.locations?.map((l) => l.kind);
  // Calendly only accepts a place that is set on the event type. Without one, it uses its own.
  const direct = type.pooling_type !== "round_robin";
  let place = !direct ? undefined : how === "meet" && (!kinds || kinds.includes("google_conference")) ? { kind: "google_conference" } : how === "phone" && kinds?.includes("outbound_call") ? { kind: "outbound_call", location: lead.phone } : undefined;
  const send = () =>
    call<{ resource: Invitee }>("/invitees", {
      event_type: event, start_time: start,
      invitee: { name: lead.name, email: lead.email, timezone: zone },
      ...(place ? { location: place } : {}),
      ...(answers.length ? { questions_and_answers: answers } : {}),
    });
  try {
    const made = await send().catch((e) => {
      if (!(e instanceof CalendlyError) || e.kind !== "down" || !place || !/location/i.test(e.message)) throw e;
      place = undefined; // this event type isn't held that way
      return send();
    });
    forgetTimes();
    if (made.resource?.status !== "active") throw new CalendlyError("unsure", "Calendly didn’t confirm the booking");
    return await toBooking(made.resource, { start, minutes: type.duration || 30, meet: place?.kind === "google_conference" });
  } catch (e) {
    // Calendly has no clear message for a time that was just taken, so look at the free times again.
    if (e instanceof CalendlyError && e.kind === "down") {
      const month = new Date(Date.parse(start) + 330 * 60_000).toISOString().slice(0, 7);
      const free = await freeTimes(month, true, typeOf({ type: of })).catch(() => null);
      if (free && !free.includes(start)) throw new CalendlyError("taken", "That time was just taken");
    }
    throw e;
  }
}

const INVITEE = /^https:\/\/api\.calendly\.com\/scheduled_events\/[\w-]+\/invitees\/[\w-]+$/;
export type Seen = { booking: Booking; by: "visitor" | "host" } | { cancelled: { by: "visitor" | "host"; reason: string } };
/** Follows a booking to its latest time, in case it was moved. Null when the address isn't a Calendly booking. */
export async function look(invitee: string): Promise<Seen | null> {
  let by: "visitor" | "host" = "visitor";
  for (let hop = 0, uri = invitee; hop < 6 && INVITEE.test(uri); hop++) {
    const i = (await call<{ resource: Invitee }>(pathOf(uri))).resource;
    if (i.status === "active") return { booking: await toBooking(i), by };
    by = i.cancellation?.canceler_type === "host" ? "host" : "visitor";
    if (!i.rescheduled || !i.new_invitee) return { cancelled: { by, reason: i.cancellation?.reason?.trim().slice(0, 300) ?? "" } };
    uri = i.new_invitee;
  }
  return null;
}
/** The latest time of a booking. Null when it was cancelled or can't be read. */
export async function latest(invitee: string): Promise<Booking | null> {
  const seen = await look(invitee);
  return seen && "booking" in seen ? seen.booking : null;
}
/** Cancels one event. A call that is already cancelled counts as done. `reason` is shown to the person by Calendly. */
export async function cancel(event: string, reason: string): Promise<void> {
  if (!/^https:\/\/api\.calendly\.com\/scheduled_events\/[\w-]+$/.test(event)) throw new CalendlyError("down", "This call has no Calendly address");
  try {
    await call(`${pathOf(event)}/cancellation`, { reason });
    forgetTimes();
  } catch (e) {
    if (!(e instanceof CalendlyError && /already (been )?cancell?ed/i.test(e.message))) throw e;
  }
}
/** What went wrong, for the team. */
export function inPlainWords(e: unknown): string {
  if (!(e instanceof CalendlyError)) return "Something went wrong.";
  const code = e.message.match(/answered (\d+)/)?.[1];
  if (e.kind === "taken") return "That time was just taken in Calendly.";
  if (e.kind === "unsure") return "Calendly didn’t give a clear answer.";
  if (code === "429") return "Calendly’s booking limit is used up for now. The Free plan allows 5 a day.";
  if (code === "401" || code === "403") return "Calendly didn’t allow it. The Calendly key may be missing a permission.";
  return code ? "Calendly refused it." : "Calendly didn’t answer.";
}

// ---- News from Calendly
/** Calendly signs its messages with this. It is made from the token, so there is no extra key to set. */
const signingKey = () => createHmac("sha256", settings()?.token ?? "").update("invictus-calendly-news").digest("hex");
export function signedByCalendly(header: string | null, body: string, now = Date.now()): boolean {
  const t = header?.match(/(?:^|,)t=(\d+)/)?.[1], v1 = header?.match(/(?:^|,)v1=([0-9a-f]{64})(?:,|$)/)?.[1];
  if (!calendlyReady() || !t || !v1 || Math.abs(now / 1000 - Number(t)) > 180) return false;
  return timingSafeEqual(Buffer.from(v1, "hex"), createHmac("sha256", signingKey()).update(`${t}.${body}`).digest());
}
export const signLikeCalendly = (body: string, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac("sha256", signingKey()).update(`${t}.${body}`).digest("hex")}`;
/** Asks Calendly to tell this website about every booking and cancellation. */
export async function subscribe(url: string): Promise<void> {
  const me = (await call<{ resource: { uri: string; current_organization: string } }>("/users/me")).resource;
  try {
    await call("/webhook_subscriptions", { url, events: ["invitee.created", "invitee.canceled"], organization: me.current_organization, user: me.uri, scope: "user", signing_key: signingKey() });
  } catch (e) {
    if (!(e instanceof CalendlyError && /answered 409|already exists/i.test(e.message))) throw e;
  }
}
export type NewsItem = { event: string; payload: { uri: string; name?: string; email?: string; old_invitee?: string | null; text_reminder_number?: string | null; questions_and_answers?: { question: string; answer: string }[]; scheduled_event?: { event_type?: string } } };
const sameEvent = (type: string | undefined, of: LeadType) => !!type && type.split("/").pop() === settings(of)?.type.split("/").pop();
/** Which of our calls a Calendly event is for. Null for your other Calendly events. "both" while they share one event. */
export const eventIsFor = (type: string | undefined): LeadType | "both" | null => {
  const website = sameEvent(type, "website"), ads = sameEvent(type, "ads");
  return website && ads ? "both" : website ? "website" : ads ? "ads" : null;
};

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
