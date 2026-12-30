// The rules for leads and calls. No server code here, so the panel and the server use the same ones.
import type { Finding } from "./audit";
import { OUTCOMES, type AdsAudit } from "./ads-audit";
import type { AD_FIELDS, Details, MORE_AD_FIELDS } from "./details";
import { INDUSTRIES } from "./industries";
import { WORDS } from "./report-words";
import { addDays, clock, dayKey, dayName, fullTime, istTime, weekday } from "./times";

export type Lead = Details & Record<(typeof AD_FIELDS)[number], string> & Partial<Record<(typeof MORE_AD_FIELDS)[number], string>>;
export type LeadType = "website" | "ads";
export const TYPE_NAMES: Record<LeadType, string> = { website: "Website check", ads: "Ads audit" };
/** Leads saved before there were two types are website checks. */
export const typeOf = (r: { type?: LeadType }): LeadType => (r.type === "ads" ? "ads" : "website");
export type Status = "no_booking" | "asked_whatsapp" | "booked";
export type Booking = { start: string; end: string; invitee: string; event: string; reschedule: string; meet: boolean; join?: string; inGoogle?: boolean; /** Booked in our own Google Calendar, without Calendly. */ own?: { id: string; google: Call["google"] } };

export const STAGES = ["new", "contacted", "booked", "proposal", "won"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_NAMES: Record<Stage, string> = { new: "New", contacted: "Contacted", booked: "Call booked", proposal: "Proposal", won: "Won" };
export const HOWS = ["meet", "phone", "whatsapp"] as const;
export type How = (typeof HOWS)[number];
export const HOW_NAMES: Record<How, string> = { meet: "Google Meet", phone: "Phone call", whatsapp: "WhatsApp call" };
export const HOW_WORDS: Record<How, string> = { meet: "on Google Meet", phone: "by phone", whatsapp: "on WhatsApp" };
export const REASONS = ["They asked", "We can’t make it", "Booked twice", "Other"] as const;

export type MailKind = "booked" | "moved" | "cancelled";
/** An email to the owner about a call. It is saved with the change, so it isn't lost if sending is interrupted. */
export type CallMail = { key: string; kind: MailKind; at: string; start: string; from?: string; by: string; state: "todo" | "sent" | "failed"; why?: string; /** Missing when it goes to the team. */ to?: "visitor" };
export type Call = {
  id: string; start: string; end: string; how: How; who: string;
  state: "up" | "came" | "missed" | "cancelled";
  /** Goes up with every change, so a change made from an old screen can be refused. */
  rev: number;
  note?: string; reason?: string; cancelledBy?: string;
  /** The missed call this one makes up for. */
  replaces?: string;
  /** Earlier times of this same call. A move is one appointment, not a cancellation and a new one. */
  was?: { start: string; at: string; by: string; invitee?: string }[];
  /** Missing on calls that are only in this panel. */
  calendly?: { invitee: string; event: string; reschedule: string; inGoogle?: boolean };
  /** The old time that Calendly couldn't cancel after a move. */
  leftover?: { event: string; start: string; why: string };
  /** Something in Calendly that no longer matches this call. */
  differs?: string;
  join?: string;
  /** `start`: the time Google Calendar has. */
  google?: { id?: string; sum?: string; start?: string; ok: boolean; why?: string; tried?: number };
  /** The visitor picked this time themselves, so Google sends them the invitation and every change. */
  invite?: boolean;
  mail?: CallMail[];
  /** The message that still has to be sent to the person on WhatsApp. */
  tell?: string;
};
export type Entry = { at: string; by: string; what: string };
export type Change =
  | { do: "book"; start: string; how: How; who: string; note: string; tell: boolean; /** The past call it makes up for, and what happened to it. */ replaces?: string; outcome?: "came" | "missed" }
  | { do: "edit"; call: string; rev: number; start: string; how: How; who: string; note: string; tell: boolean }
  | { do: "outcome"; call: string; rev: number; state: "came" | "missed" }
  | { do: "cancel"; call: string; rev: number; reason: string; tell: boolean }
  | { do: "stage"; stage: Stage; amount?: number }
  | { do: "lost" | "spam"; on: boolean }
  | { do: "follow"; day: string | null }
  | { do: "contacted" };
/** A change waits here while "Undo" is showing. Nothing is sent before it is over. */
export type Pending = { id: string; until: number; at: string; by: string; change: Change; callId: string; len: number; running?: number };

export type Crm = {
  id: string; createdAt: string; lead: Lead; status: Status;
  /** Missing means a website check. */
  type?: LeadType;
  /** The team's notes for an ads audit. */
  ads?: AdsAudit;
  booking?: Booking; note?: string; cancelled?: string;
  stage: Stage; asked?: boolean; /** Not a fit. */ lost?: boolean; /** Kept, but out of every list except Spam. */ spam?: boolean; follow?: string; notes?: string; owner?: string; amount?: number;
  /** Someone dealt with it, so it leaves Today. */
  handled?: boolean;
  /** Booked in Calendly's own window, and the time couldn't be read. */
  untimed?: boolean;
  calls: Call[]; history: Entry[]; pending?: Pending;
  /** Why the last change didn't happen. */
  failed?: { text: string; link?: string; at: string };
  /** Who added this lead by hand. */
  addedBy?: string;
};
export type Row = Crm & { price?: string; email?: { ok: boolean; why?: string }; checked: boolean; fix: number; review: number; problems: string[]; found?: string[] };

export type Member = { name: string; admin?: boolean; /** Google invites them here to the calls they take. */ email?: string };
export type Settings = {
  team: Member[];
  /** Sunday first. Null is closed. */
  hours: ([string, string] | null)[];
  off: string[]; len: number;
  mail: Record<"lead" | MailKind, boolean>;
};
export const DEFAULTS: Settings = {
  team: [{ name: "Sushil", admin: true }],
  hours: [null, ...Array.from({ length: 6 }, (): [string, string] => ["10:30", "17:30"])],
  off: [], len: 30, mail: { lead: true, booked: true, moved: true, cancelled: true },
};

// ---- Reading a lead
/** Leads saved before stages and calls existed get sensible ones. */
export function upgrade<T extends Partial<Crm> & Pick<Crm, "id" | "createdAt" | "lead" | "status">>(r: T): T & Crm {
  if (r.calls && r.stage && r.history) return r as T & Crm;
  const calls: Call[] = r.calls ?? [];
  const minutes = 30 * 60_000;
  if (!r.calls && r.cancelled) calls.push({ id: `${r.id}-old`, start: r.cancelled, end: new Date(Date.parse(r.cancelled) + minutes).toISOString(), how: "meet", who: DEFAULTS.team[0].name, state: "cancelled", rev: 1 });
  if (!r.calls && r.booking) {
    const { start, end, invitee, event, reschedule, meet, join } = r.booking;
    calls.push({ id: `${r.id}-first`, start, end, how: meet ? "meet" : "phone", who: DEFAULTS.team[0].name, state: "up", rev: 1, calendly: { invitee, event, reschedule }, join });
  }
  return {
    ...r, calls, history: r.history ?? [],
    stage: r.stage ?? (r.status === "booked" ? "booked" : r.cancelled ? "contacted" : "new"),
    asked: r.asked ?? r.status === "asked_whatsapp", untimed: r.untimed ?? (r.status === "booked" && !r.booking),
  } as T & Crm;
}
/** Keeps the older fields right. The booking page, the slides and the webhook use them. */
export function tidy<T extends Crm>(r: T): T {
  const c = liveCall(r), last = lastCall(r);
  const status: Status = c || r.untimed || last?.state === "came" ? "booked" : r.asked ? "asked_whatsapp" : "no_booking";
  const shown = c ?? (last?.state === "came" ? last : undefined);
  const gone = r.calls.filter((x) => x.state === "cancelled").at(-1);
  return {
    ...r, status, history: r.history.slice(-60),
    booking: shown ? { start: shown.start, end: shown.end, invitee: shown.calendly?.invitee ?? "", event: shown.calendly?.event ?? "", reschedule: shown.calendly?.reschedule ?? "", meet: shown.how === "meet", join: shown.join } : undefined,
    cancelled: status !== "booked" ? gone?.start : undefined,
  };
}
export const liveCall = (r: Pick<Crm, "calls">) => r.calls.filter((c) => c.state === "up").sort((a, b) => a.start.localeCompare(b.start)).at(-1);
/** The newest call that wasn't cancelled. */
export const lastCall = (r: Pick<Crm, "calls">) => r.calls.filter((c) => c.state !== "cancelled").sort((a, b) => a.start.localeCompare(b.start)).at(-1);
/** An ads audit where nobody has picked a time, or the only call was cancelled. */
export const noTimePicked = (r: Pick<Crm, "calls" | "untimed" | "type">) => typeOf(r) === "ads" && !hasBooked(r);
/** Cancelled calls never count as booked. */
export const hasBooked = (r: Pick<Crm, "calls" | "untimed">) => !!r.untimed || r.calls.some((c) => c.state !== "cancelled");
export const missedCall = (r: Pick<Crm, "calls">) => {
  const c = lastCall(r);
  return c?.state === "missed" ? c : undefined;
};
export const isOver = (c: Pick<Call, "end">, now = Date.now()) => Date.parse(c.end) <= now;
export const daysAgo = (iso: string, now = Date.now()) => Math.round((Date.parse(dayKey(new Date(now).toISOString())) - Date.parse(dayKey(iso))) / 86_400_000);

/** The website's name, or empty when there is no website. */
export const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
export const waLink = (phone: string, message = "") => `https://wa.me/${phone.replace(/\D/g, "")}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
export const nicePhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
export const problemsOf = (r: Pick<Row, "found" | "problems">) => r.found ?? [...new Set(r.problems)].slice(0, 3).map((id) => WORDS[id]?.task ?? id);
export const mainProblem = (r: Row) => typeOf(r) === "ads" ? (noTimePicked(r) ? "No time picked yet" : r.ads?.outcome ? OUTCOMES[r.ads.outcome] : "Google and Meta ads audit") : problemsOf(r)[0] ?? (r.checked ? "No problems found" : r.addedBy ? "Website not checked" : "The website couldn’t be read");

export const statusOf = (r: Pick<Crm, "status" | "booking" | "cancelled">) =>
  r.status === "booked" ? (r.booking ? `Booked for ${fullTime(r.booking.start)}` : "Booked in Calendly") : r.cancelled ? "Cancelled the call" : r.status === "asked_whatsapp" ? "Asked on WhatsApp" : "Not booked";

// ---- Making a change
type Made = { by: string; at: string; callId: string; len: number; booking?: Booking };
const endOf = (start: string, len: number) => new Date(Date.parse(start) + len * 60_000).toISOString();
const when = (iso: string) => fullTime(iso);
const CALL_NAMES: Record<LeadType, string> = { website: "website call", ads: "ads audit call" };
export const tellMoved = (name: string, start: string, how: How, moved: boolean, type: LeadType = "website") =>
  `Hi ${name}, your ${CALL_NAMES[type]} with Invictus is ${moved ? "now " : ""}on ${dayName(start).replace(/^\w+/, (d) => LONG[d] ?? d)} at ${clock(start)}, ${HOW_WORDS[how]}.${moved ? " This replaces the old time." : ""} Reply here if you need another time.`;
export const tellCancelled = (name: string, start: string, type: LeadType = "website") => `Hi ${name}, your ${CALL_NAMES[type]} with Invictus on ${dayName(start)} at ${clock(start)} is cancelled. Reply here if you would like another time.`;
const LONG: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };

/** What the lead looks like after the change. Used to show it at once, and again when it is really made. */
export function apply<T extends Crm>(r: T, change: Change, m: Made): T {
  const next: T = { ...r, calls: r.calls.map((c) => ({ ...c })), history: [...r.history], failed: undefined };
  const wrote = (what: string) => void next.history.push({ at: m.at, by: m.by, what });
  const extra = m.booking ? { calendly: { invitee: m.booking.invitee, event: m.booking.event, reschedule: m.booking.reschedule, inGoogle: m.booking.inGoogle }, join: m.booking.join, end: m.booking.end } : {};
  const drop = (c: Call, reason: string) => {
    Object.assign(c, { state: "cancelled", reason, cancelledBy: m.by, rev: c.rev + 1, tell: undefined });
    if (next.stage === "booked") next.stage = "contacted";
    wrote(`Call on ${when(c.start)} cancelled: ${reason}`);
  };
  switch (change.do) {
    case "book": {
      const old = change.outcome && next.calls.find((x) => x.id === change.replaces);
      if (old && old.state !== change.outcome) {
        Object.assign(old, { state: change.outcome, rev: old.rev + 1, tell: undefined });
        wrote(`Call on ${when(old.start)}: ${change.outcome === "came" ? "they came" : "they didn’t come"}`);
      }
      const c: Call = { id: m.callId, start: change.start, end: endOf(change.start, m.len), how: change.how, who: change.who, state: "up", rev: 1, note: change.note || undefined, replaces: change.replaces, ...extra };
      if (change.tell) c.tell = tellMoved(r.lead.name, c.start, c.how, false, typeOf(r));
      next.calls.push(c);
      Object.assign(next, { untimed: false, handled: false, follow: undefined, lost: false, spam: false });
      if (STAGES.indexOf(next.stage) < 2) next.stage = "booked";
      wrote(`Call booked for ${when(c.start)}, ${HOW_WORDS[c.how]}, with ${c.who}`);
      break;
    }
    case "edit": {
      const c = next.calls.find((x) => x.id === change.call);
      if (!c) break;
      const moved = c.start !== change.start;
      const said: string[] = [];
      if (moved) {
        said.push(`Call moved from ${when(c.start)} to ${when(change.start)}`);
        c.was = [...(c.was ?? []), { start: c.start, at: m.at, by: m.by, invitee: c.calendly?.invitee }];
        Object.assign(c, { start: change.start, end: endOf(change.start, m.len), join: c.calendly ? undefined : c.join, differs: undefined, ...extra });
        if (change.tell) c.tell = tellMoved(r.lead.name, c.start, change.how, true, typeOf(r));
        Object.assign(next, { handled: false, follow: undefined });
        if (STAGES.indexOf(next.stage) < 2) next.stage = "booked";
      }
      if (c.how !== change.how) said.push(`Call is now ${HOW_WORDS[change.how]}`);
      if (c.who !== change.who) said.push(`${change.who} takes the call`);
      Object.assign(c, { how: change.how, who: change.who, note: change.note || undefined, rev: c.rev + 1 });
      if (!said.length) said.push("Call note changed");
      said.forEach(wrote);
      break;
    }
    case "outcome": {
      const c = next.calls.find((x) => x.id === change.call);
      if (!c) break;
      Object.assign(c, { state: change.state, rev: c.rev + 1, tell: undefined });
      if (change.state === "missed") {
        next.handled = false;
        if (next.stage === "booked") next.stage = "contacted";
      } else if (STAGES.indexOf(next.stage) < 2) next.stage = "booked";
      wrote(`Call on ${when(c.start)}: ${change.state === "came" ? "they came" : "they didn’t come"}`);
      break;
    }
    case "cancel": {
      const c = next.calls.find((x) => x.id === change.call);
      if (!c) break;
      const text = change.tell ? tellCancelled(r.lead.name, c.start, typeOf(r)) : undefined;
      drop(c, change.reason);
      c.tell = text;
      break;
    }
    case "stage":
      next.stage = change.stage;
      next.amount = change.stage === "won" ? change.amount : undefined;
      if (change.stage !== "new") next.handled = true;
      wrote(change.stage === "won" ? `Won, ${money(change.amount ?? 0)}` : `Moved to ${STAGE_NAMES[change.stage]}`);
      break;
    case "lost":
    case "spam":
      next[change.do] = change.on;
      if (change.on) {
        const c = liveCall(next);
        if (c && !isOver(c, Date.parse(m.at))) drop(c, change.do === "spam" ? "Spam" : "Not a fit");
      }
      wrote(change.on ? (change.do === "spam" ? "Marked as spam" : "Marked as not a fit") : change.do === "spam" ? "Marked as not spam" : "Put back in the list");
      break;
    case "follow":
      next.follow = change.day ?? undefined;
      next.handled = false;
      wrote(change.day ? `Follow-up set for ${dayName(`${change.day}T06:00:00Z`)}` : "Follow-up removed");
      break;
    case "contacted":
      if (next.stage === "new") next.stage = "contacted";
      next.handled = true;
      if (next.follow && next.follow <= dayKey(m.at)) next.follow = undefined;
      wrote("Contacted");
  }
  return tidy(next);
}
/** The lead as the panel shows it while a change is still waiting. */
export const preview = <T extends Crm>(r: T): T => (r.pending ? apply(r, r.pending.change, { ...r.pending }) : r);
export const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** These also cancel a call that is coming up. */
export const dropsCall = (c: Change) => (c.do === "lost" || c.do === "spam") && c.on;
/** The call a change adds, moves or ends. */
export const touchesCall = (r: Crm, c: Change) => c.do === "book" || c.do === "edit" || c.do === "cancel" || c.do === "outcome" || (dropsCall(c) && !!liveCall(r));

// ---- Free times
export type Taken = { id: string; start: string; end: string; who: string };
export const takenBy = (rows: Pick<Crm, "calls">[]): Taken[] => rows.flatMap((r) => r.calls.filter((c) => c.state === "up").map(({ id, start, end, who }) => ({ id, start, end, who })));
export const clash = (taken: Taken[], start: string, len: number, who: string, except = "") =>
  taken.find((t) => t.who === who && t.id !== except && Date.parse(t.start) < Date.parse(start) + len * 60_000 && Date.parse(t.end) > Date.parse(start));
export const isDayOff = (s: Settings, day: string) => !s.hours[weekday(day)] || s.off.includes(day);
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hhmm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** Every start time inside the call hours, such as 10:30. */
export function startsOn(s: Settings, day: string): string[] {
  const h = s.hours[weekday(day)];
  if (!h) return [];
  const out: string[] = [];
  for (let t = mins(h[0]); t + s.len <= mins(h[1]); t += 30) out.push(hhmm(t));
  return out;
}
export type Why = "past" | "off" | "hours" | "taken" | "calendly";
type Ask = { start: string; who: string; except?: string; now?: number; /** Calendly's open times, when they matter for this call. */ open?: string[] | null };
/** Why a time can't be used, or null when it is free. */
export function blocked(s: Settings, taken: Taken[], a: Ask): Why | null {
  const day = dayKey(a.start);
  if (!(Date.parse(a.start) > (a.now ?? Date.now()))) return "past";
  if (isDayOff(s, day)) return "off";
  const [from, to] = s.hours[weekday(day)]!;
  if (a.start < istTime(day, from) || Date.parse(a.start) + s.len * 60_000 > Date.parse(istTime(day, to))) return "hours";
  if (clash(taken, a.start, s.len, a.who, a.except)) return "taken";
  if (a.open && !a.open.includes(a.start)) return "calendly";
  return null;
}
export const WHY_WORDS: Record<Why, string> = {
  past: "That time has passed. Pick a later one.", off: "That is a day off. Pick another day.", hours: "That is outside your call hours.",
  taken: "That time is already taken. Pick another one.", calendly: "That time isn’t free in Calendly. Pick another one.",
};

// ---- Today
export type Need = { kind: "missed" | "follow" | "asked" | "new"; row: Row; call?: Call };
const ORDER: Need["kind"][] = ["missed", "follow", "asked", "new"];
/** Who to call back, most urgent first. */
export function queue(rows: Row[], now = Date.now()): Need[] {
  const today = dayKey(new Date(now).toISOString());
  return rows.flatMap((row): Need[] => {
    if (row.lost || row.spam || row.stage === "won") return [];
    // With a follow-up date it stays away until that day.
    if (row.follow) return row.follow <= today ? [{ kind: "follow", row }] : [];
    if (row.handled || liveCall(row) || row.untimed) return [];
    const call = missedCall(row);
    if (call) return [{ kind: "missed", row, call }];
    if (row.stage !== "new") return [];
    if (row.asked) return [{ kind: "asked", row }];
    return daysAgo(row.createdAt, now) <= 3 ? [{ kind: "new", row }] : [];
  }).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.row.createdAt.localeCompare(a.row.createdAt));
}
export const allCalls = (rows: Row[]) => rows.flatMap((row) => row.calls.map((call) => ({ row, call }))).sort((a, b) => a.call.start.localeCompare(b.call.start));
export const comingUp = (rows: Row[], now = Date.now()) => allCalls(rows).filter(({ call }) => call.state === "up" && !isOver(call, now));

export type Look = { text: string; look: "" | "booked" | "wa" | "won" | "miss"; icon: "x" | "ok" | "mail" | "cal" | "warn" | "chat" | "clock" };
export function stateOf(r: Row, now = Date.now()): Look {
  const c = liveCall(r), today = dayKey(new Date(now).toISOString());
  if (r.spam) return { text: "Spam", look: "", icon: "x" };
  if (r.lost) return { text: "Not a fit", look: "", icon: "x" };
  if (r.stage === "won") return { text: "Won", look: "won", icon: "ok" };
  if (r.stage === "proposal") return { text: "Proposal sent", look: "", icon: "mail" };
  if (c && isOver(c, now)) return { text: "Did they come?", look: "wa", icon: "clock" };
  if (c) return { text: dayKey(c.start) === today ? "Call today" : dayKey(c.start) === addDays(today, 1) ? "Call tomorrow" : "Call booked", look: "booked", icon: "cal" };
  if (r.untimed) return { text: "Call booked", look: "booked", icon: "cal" };
  if (missedCall(r)) return { text: "Missed the call", look: "miss", icon: "warn" };
  if (r.stage === "booked") return { text: "Call done", look: "booked", icon: "ok" };
  if (r.asked && r.stage === "new") return { text: "Asked on WhatsApp", look: "wa", icon: "chat" };
  return r.stage === "contacted" ? { text: "Contacted", look: "", icon: "ok" } : { text: "New", look: "", icon: "clock" };
}

// ---- Leads
/** Nothing is ever deleted, so these are also the archive. Spam shows under "Spam" only. */
const KINDS: Record<string, (r: Row) => boolean> = {
  All: () => true, New: (r) => r.stage === "new" && !r.asked && !r.lost, "Asked on WhatsApp": (r) => !!r.asked && r.stage === "new" && !r.lost,
  Contacted: (r) => r.stage === "contacted" && !r.lost, "Call booked": (r) => r.stage === "booked" && !r.lost, Proposal: (r) => r.stage === "proposal" && !r.lost, Won: (r) => r.stage === "won" && !r.lost,
  "Not a fit": (r) => !!r.lost, "No time picked": (r) => noTimePicked(r) && r.stage !== "won" && !r.lost,
};
export const FILTERS: Record<string, (r: Row) => boolean> = { ...Object.fromEntries(Object.entries(KINDS).map(([name, is]) => [name, (r: Row) => !r.spam && is(r)])), Spam: (r) => !!r.spam };
/** When a lead came in: "" for any time, a number of days such as "30", or a year such as "2026". */
export function cameIn(rows: Row[], time: string, now = Date.now()): Row[] {
  if (!time) return rows;
  const from = addDays(dayKey(new Date(now).toISOString()), 1 - Number(time));
  return rows.filter((r) => (time.length === 4 ? dayKey(r.createdAt).startsWith(time) : dayKey(r.createdAt) >= from));
}
export const yearsOf = (rows: Row[]) => [...new Set(rows.map((r) => dayKey(r.createdAt).slice(0, 4)))].sort().reverse();
export function find(rows: Row[], text: string, filter = "All"): Row[] {
  const squash = (s: string) => s.toLowerCase().replace(/\s/g, "");
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const digits = text.replace(/\D/g, "");
  return rows.filter(FILTERS[filter] ?? FILTERS.All).filter((r) => {
    const { name, hospital, email, phone, website, industry, industry_other } = r.lead;
    const all = squash([name, hospital, email, phone, website, INDUSTRIES[industry].tab, industry_other].join(" "));
    return words.every((w) => all.includes(w)) || (digits.length > 4 && !/[a-z]/i.test(text) && phone.includes(digits));
  });
}
/** A list Excel opens with every letter right. Text that Excel could run as a formula is made harmless. */
export function sheet(rows: Row[], now = Date.now()): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return `"${(/^[=+\-@\t\r]/.test(s) && !/^\+[\d ]+$/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const head = ["Business", "Person", "Phone", "Email", "Website", "Industry", "Came in", "Came from", "Ad", "Status", "Stage", "Next or last call", "Call taken by", "Follow up", "Won (₹)", "Main problem", "Notes", "Type"];
  const body = rows.map((r) => {
    const c = liveCall(r) ?? lastCall(r);
    return [r.lead.hospital, r.lead.name, nicePhone(r.lead.phone), r.lead.email, r.lead.website, r.lead.industry_other || INDUSTRIES[r.lead.industry].tab, fullTime(r.createdAt), sourceOf(r), adOf(r), stateOf(r, now).text, STAGE_NAMES[r.stage], c ? fullTime(c.start) : "", c?.who ?? "", r.follow ?? "", r.amount ?? "", mainProblem(r), r.notes ?? "", TYPE_NAMES[typeOf(r)]];
  });
  return `\uFEFF${[head, ...body].map((l) => l.map(cell).join(",")).join("\r\n")}\r\n`;
}

// ---- Results
/** Where a lead came from. Facebook adds its own mark even when the ad has no source set. */
export const sourceOf = ({ lead, addedBy }: Pick<Row, "lead" | "addedBy">) => (lead.utm_source && lead.utm_source[0].toUpperCase() + lead.utm_source.slice(1)) || (lead.gclid ? "Google Ads" : lead.fbclid ? "Facebook or Instagram" : addedBy ? "Added by hand" : "Direct");
export const adOf = ({ lead }: Pick<Row, "lead">) => lead.utm_content || lead.utm_campaign || "No ad";
export type Bar = { label: string; value: number };
const group = (rows: Row[], key: (r: Row) => string) => {
  const m = new Map<string, Row[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
};
/** 0 is all time. */
export const RANGES = [7, 30, 90, 0] as const;
export function results(everyone: Row[], range: number, now = Date.now()) {
  const all = everyone.filter((r) => !r.spam);
  const today = dayKey(new Date(now).toISOString());
  const from = range ? addDays(today, 1 - range) : all.reduce((d, r) => (dayKey(r.createdAt) < d ? dayKey(r.createdAt) : d), today);
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000) + 1;
  const rows = all.filter((r) => dayKey(r.createdAt) >= from);
  // Too many columns can't be read, so days become weeks, and later stretches of four weeks.
  const step = days > 364 ? 28 : days > 31 ? 7 : 1;
  const time: (Bar & { day: string })[] = [];
  for (let end = today; end >= from; end = addDays(end, -step)) {
    const first = addDays(end, 1 - step) < from ? from : addDays(end, 1 - step);
    time.unshift({ day: first, label: `${step > 7 ? "4 weeks from " : step > 1 ? "Week of " : ""}${dayName(`${first}T06:00:00Z`)}`, value: rows.filter((r) => dayKey(r.createdAt) >= first && dayKey(r.createdAt) <= end).length });
  }
  const sum = (l: Row[]) => ({ leads: l.length, calls: l.filter(hasBooked).length, clients: l.filter((r) => r.stage === "won" && !r.lost).length, won: l.reduce((n, r) => n + (r.stage === "won" && !r.lost ? r.amount ?? 0 : 0), 0) });
  const ads = group(rows, adOf);
  const shown = ads.length > 7 ? [...ads.slice(0, 6), ["Other ads", ads.slice(6).flatMap((a) => a[1])] as [string, Row[]]] : ads;
  const bars = (g: [string, Row[]][], most = 7): Bar[] => g.slice(0, most).map(([label, l]) => ({ label, value: l.length }));
  const count = new Map<string, number>();
  for (const r of rows) for (const id of new Set(r.problems)) count.set(WORDS[id]?.task ?? id, (count.get(WORDS[id]?.task ?? id) ?? 0) + 1);
  return {
    from, today, unit: step > 7 ? "4 weeks" : step > 1 ? "week" : "day", time, ...sum(rows), ads: shown.map(([ad, l]) => ({ ad, ...sum(l) })),
    industries: bars(group(rows, (r) => INDUSTRIES[r.lead.industry].tab)), sources: bars(group(rows, sourceOf)),
    problems: [...count].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, 7),
  };
}
/** The problems worth naming in a list or an email, most serious first. */
export const topProblems = (findings: Finding[] | undefined, most = 3) => {
  const fix = (findings ?? []).filter((f) => f.level === "fix");
  return (fix.length ? fix : findings ?? []).slice(0, most).map((f) => f.title);
};
