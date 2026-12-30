import { NextResponse } from "next/server";
import { normaliseSite } from "@/lib/audit";
import { calendlyReady, freeTimes, inPlainWords, subscribe } from "@/lib/calendly";
import { hold, housekeeping, Refused, retryLeftover, retryMail, settle, shownRows, toGoogle, undo } from "@/lib/changes";
import { OUTCOMES, withAnswer } from "@/lib/ads-audit";
import { comingUp, typeOf, type Change, type Settings } from "@/lib/crm";
import { EMAIL, looksLikeWebsite, phoneDigits, readAds, text } from "@/lib/details";
import { emailTest } from "@/lib/email";
import { calendarEmail, disconnect, testEvent } from "@/lib/google";
import { toIndustry } from "@/lib/industries";
import { later } from "@/lib/later";
import { change, createLead, entry, leadRows, siteUrl } from "@/lib/lead";
import { limiter } from "@/lib/limit";
import { changeSettings, panelSettings } from "@/lib/settings";
import { snapshot, whoIs } from "@/lib/snapshot";
import { write } from "@/lib/store";
import { ME_COOKIE, signedIn } from "@/lib/team";
import { isDay, isMonth } from "@/lib/times";

export const runtime = "nodejs";
export const maxDuration = 120;
const tooManyTests = limiter(5, 10);
const say = (body: object, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

/** The panel's data. `have` is the version the panel already shows, `free` asks for Calendly's open times in one month. */
export async function GET(req: Request) {
  if (!signedIn(req)) return say({ error: "Please sign in again.", out: true }, 401);
  const q = new URL(req.url).searchParams;
  const month = q.get("free");
  if (month !== null) {
    if (!isMonth(month)) return say({ error: "Unknown month" }, 400);
    if (!calendlyReady()) return say({ times: null });
    try {
      return say({ times: await freeTimes(month, false, q.get("type") === "ads" ? "ads" : "website") });
    } catch (e) {
      return say({ times: null, down: inPlainWords(e) });
    }
  }
  try {
    const now = await snapshot(req.headers.get("cookie"));
    later(async () => housekeeping(await leadRows()));
    return now.tag === q.get("have") ? say({ same: true }) : say(now);
  } catch (e) {
    console.error("Panel", e instanceof Error ? e.message : e);
    return say({ error: "The saved leads can’t be reached right now." }, 503);
  }
}

const HHMM = /^(?:[01]\d|2[0-3]):[03]0$/;
function readHours(v: unknown): Settings["hours"] | null {
  if (!Array.isArray(v) || v.length !== 7) return null;
  const all = v.map((h) => (h === null ? null : Array.isArray(h) && h.length === 2 && HHMM.test(h[0]) && HHMM.test(h[1]) && h[0] < h[1] ? ([h[0], h[1]] as [string, string]) : undefined));
  return all.includes(undefined) || all.every((h) => h === null) ? null : (all as Settings["hours"]);
}
/** Only the parts of a change that we know, with the right shapes. */
function readChange(c: Record<string, unknown>): Change | null {
  const s = (v: unknown, n = 80) => (typeof v === "string" ? v.slice(0, n) : "");
  const note = typeof c.note === "string" ? c.note.trim().slice(0, 1000) : "";
  const call = { start: s(c.start), how: s(c.how) as "meet", who: s(c.who), note, tell: c.tell === true };
  const rev = Number(c.rev);
  const said = c.do === "outcome" ? c.state : c.outcome;
  const outcome = said === "came" || said === "missed" ? said : undefined;
  switch (c.do) {
    case "book": return { do: "book", ...call, ...(s(c.replaces) ? { replaces: s(c.replaces), outcome } : {}) };
    case "edit": return { do: "edit", call: s(c.call), rev, ...call };
    case "outcome": return outcome ? { do: "outcome", call: s(c.call), rev, state: outcome } : null;
    case "cancel": return { do: "cancel", call: s(c.call), rev, reason: text(c.reason, 200) || "Other", tell: c.tell === true };
    case "stage": return { do: "stage", stage: s(c.stage) as "new", ...(c.amount !== undefined ? { amount: Number(c.amount) } : {}) };
    case "lost": case "spam": return { do: c.do, on: c.on === true };
    case "follow": return { do: "follow", day: c.day === null ? null : s(c.day) };
    case "contacted": return { do: "contacted" };
  }
  return null;
}

/** Every change made in the panel. The answer always carries the newest version of everything. */
export async function POST(req: Request) {
  if (!signedIn(req)) return say({ error: "Please sign in again.", out: true }, 401);
  if (!req.headers.get("content-type")?.startsWith("application/json") || req.headers.get("sec-fetch-site") === "cross-site") return say({ error: "Not allowed" }, 403);
  const body: Record<string, unknown> = Object(await req.json().catch(() => null));
  const cookie = req.headers.get("cookie");
  const settings = await panelSettings();
  const me = whoIs(cookie, settings);
  const id = typeof body.id === "string" ? body.id : "", callId = typeof body.call === "string" ? body.call : "";
  const done = async (more: object = {}, status = 200) => say({ ...more, snapshot: await snapshot(cookie) }, status);
  const no = (error: string, status = 400) => say({ error }, status);
  const save = async (edit: (s: Settings) => Settings) => ((await changeSettings(edit)) ? done() : no("That wasn’t saved. Please try again.", 500));
  if (body.do === "me") {
    const name = settings.team.find((m) => m.name === body.name)?.name;
    if (!name) return no("Choose a name from the list.");
    const secure = req.headers.get("x-forwarded-proto") === "https" ? "; Secure" : "";
    return say({ snapshot: await snapshot(`${ME_COOKIE}=${encodeURIComponent(name)}`) }, 200, { "set-cookie": `${ME_COOKIE}=${encodeURIComponent(name)}; Path=/; Max-Age=${180 * 86_400}; HttpOnly; SameSite=Lax${secure}` });
  }
  if (!me) return no("First choose who you are.");
  try {
    switch (body.do) {
      case "change": {
        const c = readChange(Object(body.change));
        if (!c) return no("Unknown change");
        const p = await hold(id, c, me);
        return done({ undo: { lead: id, id: p.id, until: p.until } });
      }
      case "undo":
        return (await undo(id, String(body.pending))) ? done() : done({ error: "It was too late to undo this." }, 409);
      case "settle": // the time for "Undo" is over, and the panel wants to know how it went
        await settle(id, String(body.pending));
        return done();
      case "notes": {
        const more = { ...(typeof body.notes === "string" ? { notes: body.notes.slice(0, 4000) } : {}), ...(body.owner === null ? { owner: undefined } : settings.team.some((m) => m.name === body.owner) ? { owner: body.owner as string } : {}) };
        const r = await change(id, (r) => ({ ...r, ...more, history: "owner" in more && more.owner !== r.owner ? [...r.history, entry(me, more.owner ? `${more.owner} is in charge` : "Nobody is in charge")] : r.history }));
        if (!r) return no("We couldn’t find this lead.", 404);
        later(() => toGoogle(id));
        return done();
      }
      case "ads": { // one answer in the notes for an ads audit
        let known = true;
        const r = await change(id, (r) => {
          const ads = typeOf(r) === "ads" ? withAnswer(r.ads, body.key, body.value) : null;
          known = !!ads;
          if (!ads) return null;
          const chose = body.key === "outcome" && ads.outcome !== r.ads?.outcome;
          return { ...r, ads, history: chose ? [...r.history, entry(me, ads.outcome ? OUTCOMES[ads.outcome] : "Result of the audit removed")] : r.history };
        });
        if (!r) return no("We couldn’t find this lead.", 404);
        return known ? done() : no("That wasn’t saved. Reload the page and try again.");
      }
      case "told":
        await change(id, (r) => ({ ...r, calls: r.calls.map((c) => (c.id === callId ? { ...c, tell: undefined } : c)), history: body.skip === true ? r.history : [...r.history, entry(me, "Opened the message on WhatsApp")] }));
        return done();
      case "seen": // the note about a change that failed was read
        await change(id, (r) => ({ ...r, failed: undefined }));
        return done();
      case "again-calendly": {
        const why = await retryLeftover(id, callId);
        return why ? done({ error: `The old time is still in Calendly. ${why}` }, 502) : done();
      }
      case "again-google":
        await toGoogle(id);
        return done();
      case "again-mail":
        await retryMail(id, callId);
        return done();
      case "add": {
        const phone = phoneDigits(text(body.phone, 20)), hospital = text(body.hospital, 120), name = text(body.name, 80), email = text(body.email, 200), site = text(body.website, 300);
        const wrong = (field: string, error: string) => say({ error, field }, 400);
        if (!hospital) return wrong("hospital", "Type the business name.");
        if (!name) return wrong("name", "Type the person’s name.");
        if (!/^[6-9]\d{9}$/.test(phone)) return wrong("phone", "Type a 10-digit phone number.");
        if (email && !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@.,;<>"]{2,}$/.test(email)) return wrong("email", "Check the email address.");
        if (site && !looksLikeWebsite(site)) return wrong("website", "Check the website address.");
        const type = body.type === "ads" ? "ads" : "website";
        const same = (await leadRows()).find((r) => phoneDigits(r.lead.phone) === phone && typeOf(r) === type);
        if (same && body.anyway !== true) return say({ same: { id: same.id, name: same.lead.hospital } }, 409);
        const { record, kept } = await createLead({ name, hospital, phone: `+91${phone}`, email, website: site ? normaliseSite(site) : "", industry: toIndustry(body.industry), industry_other: "", ...readAds({}) }, null, undefined, undefined, me, type);
        return kept ? done({ added: record.id }) : no("That wasn’t saved. Please try again.", 500);
      }
      case "hours": {
        const hours = readHours(body.hours), len = Number(body.len);
        if (!hours) return no("Each day must end later than it starts.");
        if (![15, 30, 45].includes(len) || !Array.isArray(body.off) || !body.off.every(isDay)) return no("Check the call length and the days off.");
        const off = [...new Set(body.off as string[])].sort().slice(0, 100);
        return save((s) => ({ ...s, hours, len, off }));
      }
      case "mail-when": {
        const kind = body.kind as keyof Settings["mail"];
        if (!(kind in settings.mail) || typeof body.on !== "boolean") return no("Unknown setting");
        return save((s) => ({ ...s, mail: { ...s.mail, [kind]: body.on as boolean } }));
      }
      case "team-add": {
        const name = text(body.name, 40);
        if (!name) return no("Type a name.");
        if (settings.team.some((m) => m.name.toLowerCase() === name.toLowerCase())) return no("That name is already in the team.");
        return settings.team.length >= 20 ? no("The team is full.") : save((s) => ({ ...s, team: [...s.team, { name }] }));
      }
      case "team-email": {
        const email = text(body.email, 200).toLowerCase();
        if (!settings.team.some((m) => m.name === body.name)) return no("That teammate isn’t in the team any more.");
        if (email && !EMAIL.test(email)) return no("Enter an email address, such as name@example.com.");
        if (email && email === calendarEmail()) return no("That is the connected calendar’s own address. Every call is already there.");
        return save((s) => ({ ...s, team: s.team.map((m) => (m.name === body.name ? { ...m, email: email || undefined } : m)) }));
      }
      case "team-remove": {
        if (settings.team[0].name === body.name) return no("The admin can’t be removed.");
        const theirs = comingUp(await shownRows()).filter(({ call }) => call.who === body.name).length;
        if (theirs) return no(`${body.name} still has ${theirs} ${theirs === 1 ? "call" : "calls"}. Give ${theirs === 1 ? "it" : "them"} to someone else first.`);
        return save((s) => ({ ...s, team: s.team.filter((m, i) => !i || m.name !== body.name) }));
      }
      case "test-email": {
        if (tooManyTests("mail")) return no("Wait 10 minutes before the next test.");
        const said = await emailTest();
        return said.ok ? say({ ok: true }) : no(said.why ?? "The email didn’t go out.", 502);
      }
      case "test-event":
        if (tooManyTests("event")) return no("Wait 10 minutes before the next test.");
        await testEvent();
        return say({ ok: true });
      case "google-off":
        await disconnect();
        return done();
      case "calendly-live":
        if (!siteUrl().startsWith("https://")) return no("This works once the website is online.");
        try {
          await subscribe(`${siteUrl()}/api/calendly`);
        } catch (e) {
          return no(inPlainWords(e), 502);
        }
        await write("panel-news", siteUrl(), 10 * 365 * 86_400);
        return done();
    }
    return no("Unknown action");
  } catch (e) {
    if (e instanceof Refused) return done({ error: e.message, newer: e.code === "newer" }, 409);
    console.error("Panel change", e instanceof Error ? e.message : e);
    return no(e instanceof Error && /^(Google|The connection|Someone)/.test(e.message) ? e.message : "That wasn’t saved. Please try again.", 500);
  }
}
