// Every change to a lead or a call goes through here.
// A change made in the panel is first held for a few seconds, so "Undo" costs nothing: no Calendly booking, email or
// calendar event exists yet. What still has to be done is saved with the lead, so it is finished even if a server stops halfway.
import { book, calendlyReady, cancel, CalendlyError, freeTimes, inPlainWords, eventIsFor, latest, look, type NewsItem } from "./calendly";
import {
  apply, blocked, clash, comingUp, dropsCall, HOW_NAMES, HOWS, isDayOff, isOver, liveCall, preview, STAGES, takenBy, touchesCall, typeOf, WHY_WORDS,
  type Booking, type Call, type CallMail, type Change, type LeadType, type MailKind, type Pending, type Row, type Settings,
} from "./crm";
import { phoneDigits, readAds } from "./details";
import { emailBroken, emailCall, emailReady, emailUntimed, emailVisitor, visitorEmailReady } from "./email";
import { eventFor, eventId, googleLink, googleReady, GoogleError, markBroken, putEvent, removeEvent, wantsEvent } from "./google";
import { later, pace, pause } from "./later";
import { change, createLead, deliver, entry, leadRows, readLead, type LeadRecord } from "./lead";
import { panelSettings } from "./settings";
import { inTurn, newId, once } from "./store";
import { addDays, CHENNAI, dayKey, fullTime, isDay } from "./times";

/** `newer`: someone else changed it first, so the panel shows their version. */
export class Refused extends Error {
  constructor(message: string, public code: "no" | "newer" = "no") {
    super(message);
  }
}
const owner = (s: Settings) => s.team[0].name;
/** Every lead as the panel shows it, with waiting changes already in place. They hold their time too. */
export const shownRows = async () => (await leadRows()).map(preview);

// ---- Checking a change
function sameVersion(r: LeadRecord, c: Change) {
  const live = liveCall(r);
  if (c.do === "book" && live && !isOver(live) && !(c.replaces === live.id && Date.parse(live.start) <= Date.now())) throw new Refused("This person already has a call booked. Here it is.", "newer");
  if (c.do !== "edit" && c.do !== "cancel" && c.do !== "outcome") return;
  const call = r.calls.find((x) => x.id === c.call);
  if (!call || call.rev !== c.rev || call.state === "cancelled") throw new Refused("Someone changed this call a moment ago. This is the newest version.", "newer");
}
async function check(r: LeadRecord, c: Change, s: Settings) {
  sameVersion(r, c);
  const call = "call" in c ? r.calls.find((x) => x.id === c.call) : undefined;
  if (c.do === "book" || c.do === "edit") {
    if (!s.team.some((m) => m.name === c.who)) throw new Refused("Choose who takes the call.");
    if (!HOWS.includes(c.how)) throw new Refused("Choose how the call happens.");
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(c.start)) throw new Refused("Pick a day and a time.");
    const taken = takenBy(await shownRows());
    if (call && call.start === c.start) {
      if (call.state !== "up") throw new Refused("This call is over.");
      if (c.who !== call.who && clash(taken, c.start, (Date.parse(call.end) - Date.parse(call.start)) / 60_000, c.who, call.id)) throw new Refused(`${c.who} already has a call at that time.`);
      return;
    }
    if (call && isOver(call)) throw new Refused("This call is over. Book it again instead.");
    if (c.do === "book" && c.replaces) {
      const old = r.calls.find((x) => x.id === c.replaces);
      if (!old || Date.parse(old.start) > Date.now()) throw new Refused("Pick the call again.", "newer");
      if (old.state === "up" && !c.outcome) throw new Refused("First choose what happened on the last call.");
    }
    // A call that lives in Calendly can only go where Calendly has room. So can the owner's own calls, whose calendar it is.
    const inCalendly = !!call?.calendly;
    let open: string[] | null = null;
    if (calendlyReady() && (inCalendly || c.who === owner(s))) {
      open = await freeTimes(dayKey(c.start).slice(0, 7), true, typeOf(r)).catch((e) => {
        if (inCalendly) throw new Refused(`The call was not moved. ${inPlainWords(e)}`);
        return null;
      });
    }
    const why = blocked(s, taken, { start: c.start, who: c.who, except: call?.id, open });
    if (why) throw new Refused(WHY_WORDS[why]);
  }
  if (c.do === "outcome" && (!call || Date.parse(call.start) > Date.now())) throw new Refused("This call hasn’t happened yet.");
  if (c.do === "cancel" && (!call || call.state !== "up" || Date.parse(call.start) <= Date.now())) throw new Refused("This call has already started.");
  if (c.do === "stage") {
    const live = liveCall(r);
    if (!STAGES.includes(c.stage)) throw new Refused("Choose a stage.");
    if (c.stage === "won" && !(Number.isSafeInteger(c.amount) && c.amount! > 0 && c.amount! < 1e10)) throw new Refused("Type the amount in rupees, such as 50000.");
    if (c.stage === "booked" && !live && !r.untimed && !r.calls.some((x) => x.state === "came")) throw new Refused("Book a call first.");
    if ((c.stage === "new" || c.stage === "contacted") && live && !isOver(live)) throw new Refused("Cancel the call first.");
  }
  if (c.do === "follow" && c.day !== null) {
    const today = dayKey(new Date().toISOString());
    if (!isDay(c.day) || c.day <= today || c.day > addDays(today, 366)) throw new Refused("Pick a day after today.");
  }
}

// ---- Holding a change while "Undo" shows
/** Saves the change as waiting. It is carried out when the time for "Undo" is over. */
export async function hold(id: string, c: Change, by: string): Promise<Pending> {
  const s = await panelSettings();
  const before = await readLead(id);
  if (!before) throw new Refused("We couldn’t find this lead.");
  if (before.pending) {
    if (before.pending.by !== by && touchesCall(before, before.pending.change)) throw new Refused(`${before.pending.by} is changing this call right now. Try again in a few seconds.`, "newer");
    await settle(id, before.pending.id, true); // the next change ends the time for undoing the last one
  }
  const waiting = await inTurn("lock-calls", async () => {
    const r = await readLead(id);
    if (!r) throw new Refused("We couldn’t find this lead.");
    await check(r, c, s);
    const now = Date.now();
    const p: Pending = { id: newId(), at: new Date(now).toISOString(), until: now + pace.undo, by, change: c, callId: newId(), len: s.len };
    await change(id, (x) => {
      if (x.pending) throw new Refused("Someone is changing this lead right now. Try again in a few seconds.", "newer");
      sameVersion(x, c);
      return { ...x, pending: p, failed: undefined };
    });
    return p;
  });
  if (waiting === "busy") throw new Refused("Another call is being saved. Try again in a moment.");
  later(async () => {
    await pause(pace.undo + 50);
    await settle(id, waiting.id);
  });
  return waiting;
}
/** True when it was still possible. Nothing had been sent yet. */
export async function undo(id: string, pendingId: string): Promise<boolean> {
  let done = false;
  await change(id, (r) => {
    if (r.pending?.id !== pendingId || r.pending.running) return null;
    done = true;
    return { ...r, pending: undefined };
  });
  return done;
}

// ---- Carrying it out
/** The emails a call still needs: one to the team, and for an ads audit one to the visitor as well. */
const mailFor = (s: Settings, r: LeadRecord, c: Call, kind: MailKind, by: string, from?: string): CallMail[] => {
  const key = `${c.id}-${kind}-${c.was?.length ?? 0}`, at = new Date().toISOString();
  const all: CallMail[] = [
    ...(emailReady() && s.mail[kind] ? [{ key, kind, at, start: c.start, from, by, state: "todo" as const }] : []),
    ...(typeOf(r) === "ads" && r.lead.email && !r.spam && visitorEmailReady() ? [{ key: `${key}-visitor`, kind, at, start: c.start, from, by, state: "todo" as const, to: "visitor" as const }] : []),
  ];
  return [...(c.mail ?? []), ...all.filter((n) => !c.mail?.some((m) => m.key === n.key))];
};
const withCall = (r: LeadRecord, id: string, edit: (c: Call) => Partial<Call>): LeadRecord => ({ ...r, calls: r.calls.map((c) => (c.id === id ? { ...c, ...edit(c) } : c)) });
const STUCK = 100_000;

/** Makes a waiting change real: Calendly first, then the panel, then emails and Google Calendar. */
export async function settle(id: string, pendingId?: string, early = false): Promise<LeadRecord | null> {
  const s = await panelSettings();
  let before: LeadRecord | undefined;
  const after = await change(id, async (r, save) => {
    const p = r.pending;
    if (!p || (pendingId && p.id !== pendingId) || (!early && p.until > Date.now())) return null;
    const stop = (text: string, link?: string): LeadRecord => ({ ...r, pending: undefined, failed: { text, link, at: new Date().toISOString() } });
    if (p.running) return Date.now() - p.running < STUCK ? null : stop("We couldn’t confirm the last change. Check Calendly before you try again.");
    before = r;
    const c = p.change;
    const base: LeadRecord = { ...r, pending: undefined };
    const call = "call" in c ? r.calls.find((x) => x.id === c.call) : dropsCall(c) ? liveCall(r) : undefined;
    try {
      sameVersion(r, c);
    } catch {
      return stop("This was not saved, because the call changed in the meantime.");
    }
    const calendly = call?.calendly;
    if (calendly) await save({ ...r, pending: { ...p, running: Date.now() } });

    if (c.do === "edit" && call && c.start !== call.start) {
      let booking: Booking | undefined;
      if (calendly && calendlyReady()) {
        try {
          booking = await book(r, c.start, r.note ?? "", CHENNAI, c.how);
        } catch (e) {
          const unsure = e instanceof CalendlyError && e.kind === "unsure";
          return stop(`The call was not moved. ${inPlainWords(e)} ${unsure ? "Check Calendly before you try again." : "The old time still stands."}`, calendly.reschedule);
        }
      }
      let next = apply(base, c, { ...p, booking });
      next = withCall(next, call.id, (x) => ({
        mail: mailFor(s, r, x, "moved", p.by, call.start),
        ...(calendly && !booking ? { differs: "Calendly was not updated. It still has the old time." } : booking && booking.meet !== (c.how === "meet") ? { differs: `Calendly’s own email doesn’t say it is ${c.how === "meet" ? "on Google Meet" : c.how === "phone" ? "by phone" : "on WhatsApp"}.` } : {}),
      }));
      if (!booking) return next;
      // The new time is safe now, so save it before letting go of the old one.
      await save({ ...next, pending: { ...p, running: Date.now() } });
      try {
        await cancel(calendly!.event, `Your call has moved to ${fullTime(c.start)}, India time. Only the old time is cancelled.`);
      } catch (e) {
        next = withCall(next, call.id, () => ({ leftover: { event: calendly!.event, start: call.start, why: inPlainWords(e) } }));
      }
      return next;
    }

    const ends = call && (c.do === "cancel" || (dropsCall(c) && !isOver(call)));
    if (ends && calendly && calendlyReady()) {
      try {
        await cancel(calendly.event, "This call is cancelled. Message us on WhatsApp if you would like another time.");
      } catch (e) {
        return stop(`The call was not cancelled. ${inPlainWords(e)}`);
      }
    }
    let next = apply(base, c, p);
    if (ends) next = withCall(next, call.id, (x) => ({ mail: mailFor(s, next, x, "cancelled", p.by), ...(calendly && !calendlyReady() ? { differs: "Calendly was not updated. Cancel it there too." } : {}) }));
    else if (c.do === "book") next = withCall(next, p.callId, (x) => ({ mail: mailFor(s, r, x, "booked", p.by) }));
    else if (c.do === "edit" && call && calendly && c.how !== call.how) next = withCall(next, call.id, () => ({ differs: `Calendly was not updated. It still says ${HOW_NAMES[call.how]}.` }));
    return next;
  });
  if (before && after) await finish(before, after);
  return after;
}
/** Tells everyone who should know. */
async function finish(before: LeadRecord, after: LeadRecord) {
  if (before.status !== after.status || before.booking?.start !== after.booking?.start) await deliver(after, "updated");
  await flush(after.id);
}

// ---- Google Calendar and emails that still have to go out
export async function flush(id: string) {
  await toGoogle(id);
  await once(`mail-${id}`, async () => {
    const r = await readLead(id);
    for (const c of r?.calls ?? []) for (const m of c.mail ?? []) {
      if (m.state !== "todo") continue;
      const said = await (m.to === "visitor" ? emailVisitor : emailCall)(r!, c, m);
      await change(id, (x) => withCall(x, c.id, (y) => ({ mail: y.mail?.map((o) => (o.key === m.key ? { ...o, state: said.ok ? "sent" : "failed", why: said.why } : o)) })));
    }
  });
}
/** Notes that the connection to Google ended, and tells the team once. Other errors pass by. */
export async function googleFailed(e: unknown) {
  if (e instanceof GoogleError && e.kind === "gone" && (await markBroken())) await emailBroken();
}
export async function toGoogle(id: string) {
  const link = googleReady() ? await googleLink() : null;
  if (!link || link.broken) return;
  await inTurn(`google-${id}`, async () => {
    const [r, s] = await Promise.all([readLead(id), panelSettings()]);
    for (const c of r?.calls ?? []) {
      const gid = eventId(c.id);
      let edit: Partial<Call> | null = null;
      try {
        if (wantsEvent(c)) {
          const { event, sum } = eventFor(r!, c, s);
          if (c.google?.ok && c.google.sum === sum) continue;
          const join = await putEvent(gid, event, c.how === "meet", !!c.join, () => pause(pace.link), !!c.invite);
          edit = { google: { id: gid, sum, start: c.start, ok: true }, join: c.how === "meet" ? join ?? c.join : undefined };
        } else if (c.google && (c.state === "cancelled" || c.calendly)) {
          await removeEvent(gid, !!c.invite && c.state === "cancelled"); // also when we don't know if the first try reached Google
          edit = { google: undefined };
        }
      } catch (e) {
        await googleFailed(e);
        edit = { google: { ...c.google, ok: false, why: e instanceof Error ? e.message : "", tried: Date.now() } };
      }
      if (edit) await change(id, (x) => withCall(x, c.id, () => edit!));
    }
  });
}

// ---- Bookings, moves and cancellations made outside the panel
const callFrom = (b: Booking, s: Settings): Call => ({
  id: b.own?.id ?? newId(), start: b.start, end: b.end, how: b.meet ? "meet" : "phone", who: owner(s), state: "up", rev: 1, join: b.join,
  ...(b.own ? { invite: true, google: b.own.google } : { calendly: { invitee: b.invitee, event: b.event, reschedule: b.reschedule, inGoogle: b.inGoogle } }),
});
function add(r: LeadRecord, b: Booking, s: Settings, by: string, note?: string): LeadRecord {
  const c = callFrom(b, s);
  c.mail = mailFor(s, r, c, "booked", by);
  return { ...r, note: note || r.note, untimed: false, handled: false, lost: false, spam: false, follow: undefined, stage: STAGES.indexOf(r.stage) < 2 ? "booked" : r.stage, calls: [...r.calls, c], history: [...r.history, entry(by, `Call booked for ${fullTime(b.start)}`)] };
}
/** The visitor books on our page. `make` asks Calendly or Google, and runs only if there is no call yet. */
export async function visitorBooks(id: string, make: (r: LeadRecord) => Promise<Booking>, note?: string): Promise<Booking | null> {
  const s = await panelSettings();
  let before: LeadRecord | undefined;
  const r = await change(id, async (r) => {
    const live = liveCall(r);
    if (live && !isOver(live)) return null; // already booked in another tab
    before = r;
    return add(r, await make(r), s, "Visitor", note);
  });
  if (before && r) later(() => finish(before!, r));
  return r?.booking ?? null;
}
/** The visitor picks another time for the call they have. The new time is booked first, so they are never left without one. */
export async function visitorMoves(id: string, start: string, make: (r: LeadRecord, how: Call["how"]) => Promise<Booking>): Promise<LeadRecord | null> {
  const s = await panelSettings();
  let before: LeadRecord | undefined;
  const after = await change(id, async (r, save) => {
    const c = liveCall(r);
    if (!c || Date.parse(c.start) <= Date.now() || r.pending) throw new CalendlyError("down", "There is no call to move");
    if (c.start === start) return null; // the same time again, such as a second tap
    const booking = await make(r, c.how);
    before = r;
    let next = apply(r, { do: "edit", call: c.id, rev: c.rev, start, how: c.how, who: owner(s), note: c.note ?? "", tell: false }, { by: "Visitor", at: new Date().toISOString(), callId: c.id, len: s.len, booking: booking.own ? undefined : booking });
    if (booking.own) next = withCall(next, c.id, (x) => ({ google: booking.own!.google, join: booking.join ?? x.join }));
    next = withCall(next, c.id, (x) => ({ mail: mailFor(s, r, x, "moved", "Visitor", c.start) }));
    if (!c.calendly) return next;
    const old = { event: c.calendly.event, start: c.start };
    // Saved before letting go of the old time, with a note that it is still there in case we stop halfway.
    await save(withCall(next, c.id, () => ({ leftover: { ...old, why: "The move was interrupted." } })));
    try {
      await cancel(old.event, `Your call has moved to ${fullTime(start)}, India time. Only the old time is cancelled.`);
    } catch (e) {
      next = withCall(next, c.id, () => ({ leftover: { ...old, why: inPlainWords(e) } }));
    }
    return next;
  });
  if (before && after) later(() => finish(before!, after));
  return after;
}
/** The visitor finished in Calendly's own window. Without a time we can trust, only the fact is saved. */
export async function visitorBookedElsewhere(id: string, invitee: string): Promise<Booking | null> {
  const b = calendlyReady() ? await latest(invitee).catch(() => null) : null;
  if (b && Date.parse(b.start) > Date.now()) return visitorBooks(id, async () => b);
  const s = await panelSettings();
  let first = false;
  const r = await change(id, (r) => {
    if (r.untimed || liveCall(r)) return null;
    first = true;
    return { ...r, untimed: true, stage: STAGES.indexOf(r.stage) < 2 ? "booked" : r.stage, history: [...r.history, entry("Visitor", "Booked in Calendly")] };
  });
  if (r && first) later(async () => {
    await deliver(r, "updated");
    if (emailReady() && s.mail.booked) await emailUntimed(r);
  });
  return null;
}
/** Is this time taken by a call Calendly doesn't know about, or on a day off? */
export async function visitorCant(): Promise<(start: string) => boolean> {
  const [rows, s] = await Promise.all([shownRows(), panelSettings()]);
  const taken = takenBy(rows.map((r) => ({ calls: r.calls.filter((c) => !c.calendly) })));
  return (start) => isDayOff(s, dayKey(start)) || !!clash(taken, start, s.len, owner(s));
}

/** Looks in Calendly for changes to this lead's call. Finding the same thing twice changes nothing. */
export async function syncLead(id: string): Promise<LeadRecord | null> {
  const r0 = await readLead(id);
  const call = r0 && liveCall(r0);
  if (!r0 || !call?.calendly || !calendlyReady()) return r0;
  const { invitee } = call.calendly;
  const seen = await look(invitee);
  if (!seen) return r0;
  const s = await panelSettings();
  const by = ("cancelled" in seen ? seen.cancelled.by : seen.by) === "host" ? "In Calendly" : "Visitor";
  let before: LeadRecord | undefined;
  const after = await change(id, (r) => {
    const c = r.calls.find((x) => x.id === call.id);
    if (c?.state !== "up" || c.calendly?.invitee !== invitee) return null; // changed here while we were looking
    if ("cancelled" in seen) {
      before = r;
      const gone = withCall(r, c.id, (x) => ({ state: "cancelled", reason: seen.cancelled.reason || "No reason given", cancelledBy: by, rev: x.rev + 1, tell: undefined, mail: mailFor(s, r, x, "cancelled", by) }));
      return { ...gone, stage: r.stage === "booked" ? "contacted" : r.stage, handled: false, history: [...r.history, entry(by, `Call on ${fullTime(c.start)} cancelled${seen.cancelled.reason ? `: ${seen.cancelled.reason}` : ""}`)] };
    }
    const b = seen.booking;
    const calendly = { invitee: b.invitee, event: b.event, reschedule: b.reschedule, inGoogle: b.inGoogle ?? c.calendly.inGoogle };
    if (b.start === c.start) {
      const same = calendly.invitee === c.calendly.invitee && calendly.inGoogle === c.calendly.inGoogle && (b.join ?? c.join) === c.join;
      return same ? null : withCall(r, c.id, () => ({ calendly, join: b.join ?? c.join }));
    }
    before = r;
    const moved = withCall(r, c.id, (x) => ({ start: b.start, end: b.end, calendly, join: b.join, rev: x.rev + 1, differs: undefined, tell: undefined, was: [...(x.was ?? []), { start: x.start, at: new Date().toISOString(), by, invitee }] }));
    return { ...withCall(moved, c.id, (x) => ({ mail: mailFor(s, r, x, "moved", by, c.start) })), history: [...r.history, entry(by, `Call moved from ${fullTime(c.start)} to ${fullTime(b.start)}`)] };
  });
  if (before && after) await finish(before, after);
  return after;
}

/** Calendly says something happened. It may say so twice, late, or in the wrong order. */
export async function onNews({ event, payload: p }: NewsItem): Promise<void> {
  const holder = (rows: Row[], uri?: string | null) => (uri ? rows.find((r) => r.calls.some((c) => c.calendly?.invitee === uri)) : undefined);
  const known = async () => {
    const rows = await leadRows();
    return { rows, row: holder(rows, p.uri) ?? holder(rows, p.old_invitee), old: rows.some((r) => r.calls.some((c) => c.was?.some((w) => w.invitee === p.uri))) };
  };
  let { rows, row, old } = await known();
  if (!row && !old && event === "invitee.created") {
    const kind = eventIsFor(p.scheduled_event?.event_type);
    if (!kind) return;
    const phone = phoneDigits(p.text_reminder_number || p.questions_and_answers?.find((q) => /phone|whatsapp|mobile/i.test(q.question))?.answer || "");
    const theirs = (r: Row) => (kind === "both" || typeOf(r) === kind) && ((!!p.email && r.lead.email.toLowerCase() === p.email.toLowerCase()) || (phone.length === 10 && phoneDigits(r.lead.phone) === phone));
    // Our own page may be saving this very booking. Wait for it, then look again.
    await Promise.all(rows.filter(theirs).map((r) => change(r.id, () => null)));
    ({ rows, row, old } = await known());
    if (!row && !old) return adopt(rows.find((r) => theirs(r) && liveCall(r)) ?? rows.find(theirs), p, phone, kind === "ads" ? "ads" : "website");
  }
  if (row) await syncLead(row.id);
}
/** A booking made straight in Calendly. It joins the lead it belongs to, or starts a new one. */
async function adopt(row: Row | undefined, p: NewsItem["payload"], phone: string, type: LeadType) {
  const b = await latest(p.uri);
  if (!b || Date.parse(b.start) <= Date.now()) return;
  const s = await panelSettings();
  const website = p.questions_and_answers?.find((q) => /website|url|site/i.test(q.question))?.answer.trim() ?? "";
  const id = row?.id ?? (await createLead({ name: p.name || "Unknown", hospital: p.name || "Booked in Calendly", website: /^https?:\/\/[^\s.]+\.[^\s]+$/.test(website) ? website.slice(0, 300) : "", industry: "other", industry_other: "", email: p.email ?? "", phone: phone.length === 10 ? `+91${phone}` : "", ...readAds({}) }, null, undefined, newId(), "Calendly", type)).record.id;
  let before: LeadRecord | undefined;
  const after = await change(id, (r) => {
    const live = liveCall(r);
    if (!live || isOver(live)) {
      before = r;
      return add(r, b, s, "Visitor");
    }
    if (live.calendly) return null;
    // It was added by hand first. From now on Calendly looks after it, and our own calendar event goes.
    before = r;
    const moved = live.start !== b.start;
    const next = withCall(r, live.id, (x) => ({
      start: b.start, end: b.end, join: b.join, how: b.meet ? "meet" : x.how, rev: x.rev + 1, calendly: callFrom(b, s).calendly,
      ...(moved ? { was: [...(x.was ?? []), { start: x.start, at: new Date().toISOString(), by: "Visitor" }] } : {}),
    }));
    return { ...(moved ? withCall(next, live.id, (x) => ({ mail: mailFor(s, r, x, "moved", "Visitor", live.start) })) : next), history: [...r.history, entry("Visitor", moved ? `Booked in Calendly instead, ${fullTime(b.start)}` : "Also booked in Calendly")] };
  });
  if (before && after) await finish(before, after);
}

// ---- Trying again, and work left behind
export async function retryLeftover(id: string, callId: string): Promise<string | null> {
  const c = (await readLead(id))?.calls.find((x) => x.id === callId);
  if (!c?.leftover) return null;
  try {
    await cancel(c.leftover.event, `Your call has moved to ${fullTime(c.start)}, India time. Only the old time is cancelled.`);
  } catch (e) {
    return inPlainWords(e);
  }
  await change(id, (r) => withCall(r, callId, () => ({ leftover: undefined })));
  return null;
}
export async function retryMail(id: string, callId: string) {
  await change(id, (r) => withCall(r, callId, (c) => ({ mail: c.mail?.map((m) => (m.state === "failed" ? { ...m, state: "todo" } : m)) })));
  await flush(id);
}
/** Google was just connected, or came back. Past calls are left out. */
export const allToGoogle = async () => {
  for (const r of await leadRows()) if (r.calls.some((c) => wantsEvent(c) || (c.google && !c.google.ok))) await toGoogle(r.id);
};
const looked = new Map<string, number>();
let calendlyQuiet = false;
export const calendlyStale = () => calendlyQuiet;
/** Finishes what was interrupted, and asks Calendly about the next calls. Each call at most once in 5 minutes. */
export async function housekeeping(rows: Row[], all = false) {
  const now = Date.now();
  const linked = await googleLink();
  const jobs: (() => Promise<unknown>)[] = [];
  for (const r of rows) {
    if (r.pending && (r.pending.running ? now - r.pending.running > STUCK : now > r.pending.until + 3_000)) jobs.push(() => settle(r.id));
    const late = r.calls.some((c) => c.mail?.some((m) => m.state === "todo" && now - Date.parse(m.at) > 60_000));
    const google = linked && !linked.broken && r.calls.some((c) => (wantsEvent(c, now) ? !c.google?.ok || (!!c.google.start && c.google.start !== c.start) : c.google && (c.state === "cancelled" || c.calendly)) && now - (c.google?.tried ?? 0) > 120_000);
    if (late || google) jobs.push(() => flush(r.id));
  }
  if (calendlyReady()) {
    const due = comingUp(rows, now).filter(({ row, call }) => call.calendly && !row.pending && (all || now - (looked.get(row.id) ?? 0) > 5 * 60_000)).slice(0, all ? 60 : 12);
    for (const { row } of due) looked.set(row.id, now);
    let failed = 0;
    jobs.push(async () => {
      await Promise.all(due.map(({ row }) => syncLead(row.id).catch(() => void failed++)));
      if (due.length) calendlyQuiet = failed > 0;
    });
  }
  const done = await Promise.allSettled(jobs.map((j) => j()));
  for (const d of done) if (d.status === "rejected") console.error("Housekeeping", d.reason instanceof Error ? d.reason.message : d.reason);
}
