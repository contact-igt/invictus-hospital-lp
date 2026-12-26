import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { POST as audit, summarise } from "../app/api/audit/route";
import { GET as times, POST as book } from "../app/api/booking/route";
import { GET as calendar } from "../app/api/booking/calendar/route";
import { POST as leadRoute } from "../app/api/lead/route";
import type { Finding, Report } from "../lib/audit";
import { forgetTimes, latest } from "../lib/calendly";
import { emailTest } from "../lib/email";
import { leadRows, readLead, type LeadRow } from "../lib/lead";
import { calls, freshRows, numbers, search } from "../lib/panel";
import { newSession, passwordOk, safeNext, sessionOk } from "../lib/team";
import { addMonths, clock, dayKey, fullTime, monthDays } from "../lib/times";
import { plan, rupees, visitorPath, WORDS } from "../lib/report-words";
import { startCalendly, type FakeCalendly } from "./calendly";
import { startSite } from "./site";

const folder = mkdtempSync(path.join(tmpdir(), "website-check-"));
const got: any[] = [];
let hook: http.Server, site: Awaited<ReturnType<typeof startSite>>, calendly: FakeCalendly;
const hookUrl = () => `http://127.0.0.1:${(hook.address() as AddressInfo).port}/`;

before(async () => {
  process.env.DATA_DIR = folder;
  process.env.AUDIT_ALLOW_PRIVATE = "1";
  hook = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => (got.push(JSON.parse(body)), res.end("ok")));
  });
  await new Promise<void>((ok) => hook.listen(0, "127.0.0.1", ok));
  site = await startSite();
  calendly = await startCalendly();
  process.env.CALENDLY_API_URL = calendly.url;
});
beforeEach(() => {
  got.length = 0;
  calendly.mode = "ok";
  forgetTimes();
  process.env.LEAD_WEBHOOK_URL = hookUrl();
  process.env.CALENDLY_TOKEN = "test-token";
  process.env.CALENDLY_EVENT_TYPE = "ABC";
});
after(() => {
  hook.close();
  site.close();
  calendly.close();
  rmSync(folder, { recursive: true });
});

let visitor = 0;
const post = (route: (r: Request) => Promise<Response>, body: unknown, cookie = "") =>
  route(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body), headers: { cookie, "x-forwarded-for": `10.0.0.${++visitor}` } }));
const lead = { name: "Asha", hospital: "City Care", email: "asha@example.com", phone: "98765 43210", website: "example.com", industry: "health", consent: true };
const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0];
async function run(extra: object = {}) {
  const res = await post(audit, { ...lead, website: site.url, ...extra });
  const raw = await res.text();
  return { raw, cookie: cookieOf(res), setCookie: res.headers.get("set-cookie")!, last: JSON.parse(raw.trim().split("\n").at(-1)!) };
}
/** The first free time next month, so tests never depend on today's date. */
async function freeTime(n = 0) {
  const month = addMonths(dayKey(new Date().toISOString()).slice(0, 7), 1);
  return (await (await times(new Request(`http://localhost/api/booking?month=${month}`))).json()).times[n] as string;
}

test("bad details are refused, and the answer names the box to correct", async () => {
  const cases = [[{ phone: "98765" }, "phone"], [{ email: "asha@" }, "email"], [{ email: "" }, "email"], [{ consent: false }, "consent"], [{ name: "" }, "name"], [{ hospital: " " }, "hospital"], [{ website: "nonsense" }, "website"], [{ website: "http://10.0.0.1/" }, "website"]] as const;
  delete process.env.AUDIT_ALLOW_PRIVATE;
  for (const [change, field] of cases) {
    const res = await post(audit, { ...lead, ...change });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).field, field);
  }
  process.env.AUDIT_ALLOW_PRIVATE = "1";
  assert.equal((await post(audit, { ...lead, company_fax: "x" })).status, 400);
  assert.equal(got.length, 0);
});

test("a lead is saved once, with its industry and ad details, whatever they contain", async () => {
  const a = await run({ industry: "other", industry_other: "Car repair", utm_source: "facebook", utm_campaign: "x".repeat(500), fbclid: "abc" });
  assert.deepEqual([a.last.type, a.last.saved], ["done", true]);
  assert.equal(got.length, 1);
  const { lead: l, event } = got[0];
  assert.deepEqual([event, l.industry, l.industry_other, l.email, l.phone, l.booking_status, l.utm_source, l.utm_campaign.length, l.utm_content], ["created", "other", "Car repair", "asha@example.com", "+919876543210", "no_booking", "facebook", 200, ""]);
  await run({ industry: { a: 1 }, industry_other: "ignored", utm_source: 7, utm_content: ["x"], fbclid: null });
  assert.deepEqual([got[1].lead.industry, got[1].lead.industry_other, got[1].lead.utm_source], ["health", "", ""]);
  // The lead is kept even when the website can't be read, and "saved" is honest when nothing is set up.
  const c = await run({ website: "http://127.0.0.1:1/" });
  assert.deepEqual([c.last.summary, c.last.saved], [null, true]);
  delete process.env.LEAD_WEBHOOK_URL;
  assert.equal((await run()).last.saved, false);
});

test("the browser gets up to three problems, and only a count of the rest", async () => {
  const { raw, last, setCookie } = await run();
  const all = got[0].report.findings as Finding[];
  const fix = all.filter((f) => f.level === "fix");
  assert.equal(last.summary.shown.length, Math.min(3, fix.length));
  assert.deepEqual([last.summary.fix, last.summary.review], [fix.length, all.length - fix.length]);
  for (const f of [...fix.slice(3), ...all.filter((f) => f.level === "check")]) assert.ok(!raw.includes(f.title), f.title);
  for (const f of all) assert.ok(!raw.includes(f.detail));
  assert.ok(!raw.includes(got[0].leadId), "the team's report address isn't sent to the browser");
  assert.match(setCookie, /HttpOnly; SameSite=Lax/);
  const none = summarise({ site: "https://a.com/", pagesChecked: 2, findings: [], passed: ["Links"], limited: false } as unknown as Report);
  assert.deepEqual([none.fix, none.review, none.passed], [0, 0, ["Links"]]);
});

test("booking: confirmed by Calendly, saved on the same lead, and never booked twice", async () => {
  const { cookie } = await run();
  const start = await freeTime();
  const [a, b] = await Promise.all([post(book, { start, note: "Our menu", zone: "Europe/London" }, cookie), post(book, { start, zone: "Europe/London" }, cookie)]);
  const again = await post(book, { start }, cookie);
  assert.ok([a, b].some((r) => r.status === 200));
  assert.equal(again.status, 200);
  assert.equal(calendly.booked.length, 1);
  const sent = calendly.booked[0];
  assert.deepEqual([sent.invitee.email, sent.invitee.timezone, sent.location.kind, sent.questions_and_answers[0].answer], ["asha@example.com", "Europe/London", "google_conference", site.url]);
  assert.deepEqual([...calendly.tokens], ["Bearer test-token"]);
  const said = (await again.json()).booked;
  assert.deepEqual(Object.keys(said).sort(), ["end", "meet", "reschedule", "start"]);
  assert.equal(said.start, start);
  assert.deepEqual(got.map((g) => [g.event, g.lead.booking_status, g.lead.booking_time]), [["created", "no_booking", ""], ["updated", "booked", start]]);
  assert.equal(got[0].leadId, got[1].leadId);
  // A later tap on WhatsApp doesn't undo a booking.
  await post(leadRoute, { asked: true }, cookie);
  assert.equal((await readLead(got[0].leadId))?.status, "booked");
  const file = await calendar(new Request("http://localhost/x", { headers: { cookie } }));
  assert.match(await file.text(), new RegExp(`DTSTART:${start.replace(/[-:]|\.000/g, "")}`));
  // Moved or cancelled in Calendly
  const uri = "https://api.calendly.com/scheduled_events/ev1/invitees/in1";
  const moved = "2030-01-07T06:00:00.000Z";
  calendly.move(moved);
  assert.equal((await latest(uri))?.start, moved);
  calendly.cancel();
  assert.equal(await latest(uri), null);
  assert.equal(await latest("https://evil.example/scheduled_events/ev1/invitees/in1"), null);
});

test("booking: a taken time, no answer, an error and no settings are told apart", async () => {
  const { cookie } = await run();
  const start = await freeTime(3);
  const kind = async (s = start) => (await (await post(book, { start: s }, cookie)).json()).error;
  calendly.mode = "taken";
  assert.equal(await kind(), "taken");
  forgetTimes();
  assert.ok((await freeTime(3)) !== start, "the taken time is gone from the list");
  const next = await freeTime(4);
  calendly.mode = "silent";
  assert.equal(await kind(next), "unsure");
  calendly.mode = "error";
  assert.equal(await kind(next), "down");
  forgetTimes();
  const month = addMonths(dayKey(new Date().toISOString()).slice(0, 7), 1);
  assert.equal((await times(new Request(`http://localhost/x?month=${month}`))).status, 502);
  delete process.env.CALENDLY_TOKEN;
  assert.equal((await times(new Request(`http://localhost/x?month=${month}`))).status, 503);
  assert.equal(got.at(-1).lead.booking_status, "no_booking");
  // Without the visit's cookie nothing can be booked.
  assert.equal((await post(book, { start })).status, 401);
});

test("opening the booking page directly, and asking on WhatsApp", async () => {
  assert.equal((await (await post(leadRoute, { ...lead, email: "x" })).json()).field, "email");
  const res = await post(leadRoute, lead);
  assert.deepEqual(await res.json(), { saved: true, kept: true });
  await post(leadRoute, { asked: true }, cookieOf(res));
  await post(leadRoute, { asked: true }, cookieOf(res));
  assert.deepEqual(got.map((g) => g.lead.booking_status), ["no_booking", "asked_whatsapp"]);
  assert.equal((await leadRows())[0].id, got[0].leadId);
  assert.equal(await readLead("../../package"), null);
});

test("team login", () => {
  delete process.env.TEAM_PASSWORD;
  assert.equal(passwordOk(""), false);
  assert.equal(sessionOk("9999999999999.x"), false);
  process.env.TEAM_PASSWORD = "test only 12345";
  assert.equal(passwordOk("wrong"), false);
  assert.equal(passwordOk("test only 12345"), true);
  const s = newSession();
  assert.equal(sessionOk(s), true);
  assert.equal(sessionOk(s.replace(/^\d/, "9")), false);
  assert.equal(sessionOk(s, Date.now() + 13 * 3_600_000), false);
  process.env.TEAM_PASSWORD = "changed password";
  assert.equal(sessionOk(s), false);
  delete process.env.TEAM_PASSWORD;
  assert.equal(safeNext("/team/report/abc-1"), "/team/report/abc-1");
  assert.equal(safeNext("/team/leads"), "/team/leads");
  for (const v of ["https://evil.example", "//evil.example", "/team/report/../../x", null]) assert.equal(safeNext(v), "/team");
});

test("dates and words for the call", () => {
  assert.equal(fullTime("2027-01-05T06:00:00Z"), "Tue, 5 January, 11:30 am");
  assert.equal(clock("2027-01-05T18:30:00Z"), "12:00 am");
  assert.equal(monthDays("2027-02").length, 28); // starts on a Monday
  assert.equal(monthDays("2027-01").indexOf("2027-01-01"), 4);
  assert.deepEqual([rupees("12500"), rupees("₹1,25,000/-"), rupees("abc"), rupees("12")], ["₹12,500", "₹1,25,000", null, null]);
  const f = (id: string, area: string, level = "fix") => ({ id, area, level, title: id, detail: "", pages: [] }) as Finding;
  const list = [f("whatsapp-broken", "Contact"), f("https", "Privacy"), f("title", "SEO"), f("blog-old", "Blog", "check")];
  assert.deepEqual(visitorPath(list).map((s) => [s.stuck, s.note]), [[true, "title"], [true, "https"], [false, "To review: blog-old"], [true, "whatsapp-broken"]]);
  assert.deepEqual(plan(list).map((s) => s.tasks.length), [2, 1, 1]);
});

test("every finding has words for the call", async () => {
  const { readFile } = await import("node:fs/promises");
  const code = (await Promise.all(["lib/audit.ts", "lib/industry-checks.ts"].map((f) => readFile(f, "utf8")))).join("\n");
  const ids = new Set([...code.matchAll(/\bid: "([\w-]+)"|\badd\(\s*"([\w-]+)"/g)].map((m) => m[1] ?? m[2]));
  assert.ok(ids.size > 5, "found the ids in the code");
  for (const id of ids) assert.ok(WORDS[id], `${id} is missing from lib/report-words.ts`);
});

test("every new lead is emailed once, and a failed email is noted on the lead", async () => {
  const mails: any[] = [];
  let answers = [200];
  const resend = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => {
      const code = answers.shift() ?? 200;
      mails.push({ code, key: req.headers["idempotency-key"], ...JSON.parse(body) });
      res.writeHead(code).end(JSON.stringify(code === 200 ? { id: "1" } : { message: "Not allowed" }));
    });
  });
  await new Promise<void>((ok) => resend.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { RESEND_API_URL: `http://127.0.0.1:${(resend.address() as AddressInfo).port}`, RESEND_API_KEY: "test", LEAD_EMAIL_TO: "team@example.com" });
  delete process.env.LEAD_WEBHOOK_URL;
  try {
    const a = await run();
    assert.equal(a.last.saved, true);
    assert.equal(mails.length, 1);
    assert.deepEqual([mails[0].to, mails[0].subject, mails[0].reply_to], [["team@example.com"], "New lead: City Care", "asha@example.com"]);
    for (const part of ["Asha", "+919876543210", site.url, "/team/lead/"]) assert.ok(mails[0].text.includes(part), part);
    answers = [500, 200]; // a hiccup is tried again, with the same key so it can't arrive twice
    assert.equal((await run()).last.saved, true);
    assert.equal(mails[1].key, mails[2].key);
    answers = [403];
    assert.equal((await run()).last.saved, false);
    assert.equal(mails.length, 4);
    const newest = (await leadRows())[0];
    assert.equal(newest.email?.ok, false);
    assert.match(newest.email?.why ?? "", /403: Not allowed/);
    assert.equal((await emailTest()).ok, true);
  } finally {
    resend.close();
    for (const k of ["RESEND_API_URL", "RESEND_API_KEY", "LEAD_EMAIL_TO"]) delete process.env[k];
  }
});

test("dashboard numbers, search and appointments", async () => {
  const now = Date.parse("2027-01-10T06:00:00Z");
  const row = (id: string, createdAt: string, more: object = {}, details: object = {}) => ({ id, createdAt, status: "no_booking", problems: ["title", "title"], lead: { ...lead, industry_other: "", utm_source: "", fbclid: "", ...details }, ...more }) as unknown as LeadRow;
  const booking = (start: string) => ({ status: "booked", booking: { start, end: new Date(Date.parse(start) + 1_800_000).toISOString() } });
  const all = [
    row("a", "2027-01-09T19:00:00Z", booking("2027-01-11T06:00:00Z")), // already the 10th in Chennai
    row("b", "2027-01-05T06:00:00Z", booking("2027-01-08T06:00:00Z"), { industry: "food", utm_source: "google", hospital: "Dosa House" }),
    row("c", "2027-01-05T07:00:00Z", { status: "asked_whatsapp" }, { fbclid: "x" }),
    row("d", "2026-12-20T06:00:00Z", { cancelled: "2026-12-22T06:00:00Z" }),
  ];
  const week = numbers(all, 7, now);
  assert.deepEqual([week.leads, week.booked, week.rate, week.whatsapp, week.today, week.time.length], [3, 2, 67, 1, 1, 7]);
  assert.deepEqual(week.time.map((t) => t.value), [0, 2, 0, 0, 0, 0, 1]);
  assert.equal(week.sources.length, 3);
  assert.equal(week.problems[0].value, 3);
  const quarter = numbers(all, 90, now);
  assert.equal(quarter.time.reduce((n, t) => n + t.value, 0), 4);
  assert.equal(numbers([], 30, now).rate, null);
  assert.deepEqual(search(all, { text: "dosa asha", status: "", industry: "" }).map((r) => r.id), ["b"]);
  assert.deepEqual(search(all, { text: "", status: "cancelled", industry: "" }).map((r) => r.id), ["d"]);
  const c = calls(all, now);
  assert.deepEqual([c.upcoming, c.past, c.cancelled].map((l) => l.map((r) => r.id).join()), ["a", "b", "d"]);
});

test("a call cancelled in Calendly moves to cancelled, and can be booked again", async () => {
  const { cookie } = await run();
  const start = await freeTime(6);
  await post(book, { start }, cookie);
  const id = got[0].leadId;
  assert.equal((await readLead(id))?.status, "booked");
  calendly.cancel();
  const { rows } = await freshRows();
  const row = rows.find((r) => r.id === id)!;
  assert.deepEqual([row.status, row.booking, row.cancelled], ["no_booking", undefined, start]);
  await post(book, { start: await freeTime(7) }, cookie);
  assert.deepEqual([(await readLead(id))?.status, (await readLead(id))?.cancelled], ["booked", undefined]);
});

test("leads are kept in the online database when it is set", async () => {
  const text = new Map<string, string>(), rows = new Map<string, string>();
  const db = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => {
      const [name, a, b, c] = JSON.parse(body) as string[];
      const run: Record<string, () => unknown> = {
        SET: () => (text.set(a, b), "OK"), GET: () => text.get(a) ?? null, DEL: () => +text.delete(a),
        HSET: () => (rows.set(b, c), 1), HVALS: () => [...rows.values()], HDEL: () => +rows.delete(b),
      };
      res.end(JSON.stringify({ result: run[name]() }));
    });
  });
  await new Promise<void>((ok) => db.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { KV_REST_API_URL: `http://127.0.0.1:${(db.address() as AddressInfo).port}`, KV_REST_API_TOKEN: "test" });
  try {
    const res = await post(leadRoute, lead);
    await post(leadRoute, { asked: true }, cookieOf(res));
    assert.deepEqual((await leadRows()).map((r) => r.status), ["asked_whatsapp"]);
    assert.equal((await leadRows(Date.now() + 91 * 86_400_000)).length, 0);
    assert.equal(rows.size, 0, "leads older than 90 days are removed");
  } finally {
    db.close();
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  }
});
