// The hospital ads audit: the form, the booking, the emails and the team's notes. Every outside service is a stand-in.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { POST as formRoute } from "../app/api/hospital-ads/route";
import { GET as mineRoute, POST as bookRoute } from "../app/api/hospital-ads/booking/route";
import { GET as calendarRoute } from "../app/api/booking/calendar/route";
import { GET as timesRoute, POST as websiteBook } from "../app/api/booking/route";
import { POST as panelRoute } from "../app/api/team/panel/route";
import { firstMessage } from "../components/panel/message";
import { withAnswer } from "../lib/ads-audit";
import { forgetTimes } from "../lib/calendly";
import { DEFAULTS, FILTERS, liveCall, noTimePicked, sheet, typeOf } from "../lib/crm";
import { CASES, CHECKLIST, MAIN_CASE } from "../lib/hospital-ads";
import { pace, quiet } from "../lib/later";
import { createLead, leadRows, readLead } from "../lib/lead";
import { changeSettings } from "../lib/settings";
import { newSession, TEAM_COOKIE } from "../lib/team";
import { addDays, dayKey, istTime, mondayOf } from "../lib/times";
import { startCalendly, type FakeCalendly } from "./calendly";

const folder = mkdtempSync(path.join(tmpdir(), "ads-"));
let calendly: FakeCalendly, resend: http.Server;
const mails: { subject: string; text: string; html: string; key: string; to: string[] }[] = [];
let mailCode = 200;
const monday = addDays(mondayOf(dayKey(new Date().toISOString())), 14);
const at = (n: number, t: string) => istTime(addDays(monday, n), t);

before(async () => {
  calendly = await startCalendly();
  resend = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => {
      if (mailCode === 200) mails.push({ key: String(req.headers["idempotency-key"]), ...JSON.parse(body) });
      res.writeHead(mailCode).end(JSON.stringify(mailCode === 200 ? { id: "1" } : { message: "Not allowed" }));
    });
  });
  await new Promise<void>((ok) => resend.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { DATA_DIR: folder, TEAM_PASSWORD: "test only 12345", LEAD_EMAIL_TO: "owner@example.com", LEAD_EMAIL_FROM: "Audit <audit@example.com>", RESEND_API_KEY: "test", SITE_URL: "http://localhost:3417", CALENDLY_API_URL: calendly.url, RESEND_API_URL: `http://127.0.0.1:${(resend.address() as AddressInfo).port}` });
});
beforeEach(async () => {
  await quiet();
  for (const f of readdirSync(folder)) rmSync(path.join(folder, f), { recursive: true });
  Object.assign(pace, { undo: 0, retry: [1, 1], link: 1 });
  Object.assign(calendly, { mode: "ok", stuck: false, reasons: [] });
  calendly.booked.length = 0;
  calendly.clear();
  forgetTimes();
  mails.length = 0;
  mailCode = 200;
  delete process.env.LEAD_WEBHOOK_URL;
  delete process.env.CALENDLY_ADS_EVENT_TYPE;
  process.env.CALENDLY_TOKEN = "test-token";
  process.env.CALENDLY_EVENT_TYPE = "ABC";
  await changeSettings(() => ({ ...DEFAULTS, team: [{ name: "Sushil", admin: true }] }));
});
after(() => {
  calendly.close();
  resend.close();
  rmSync(folder, { recursive: true });
});

let ip = 0;
const good = { name: "Dr. Meena", phone: "+91 98765 43210", email: "meena@example.com", hospital: "Test Hospital", website: "testhospital.example", consent: true };
async function form(body: object, cookie = "", from = `10.2.0.${++ip}`) {
  const res = await formRoute(new Request("http://localhost/api/hospital-ads", { method: "POST", body: JSON.stringify(body), headers: { cookie, "x-forwarded-for": from } }));
  await quiet();
  return { status: res.status, cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "", full: res.headers.get("set-cookie") ?? "", ...(await res.json()) };
}
async function booking(cookie: string, body: object) {
  const res = await bookRoute(new Request("http://localhost/api/hospital-ads/booking", { method: "POST", body: JSON.stringify(body), headers: { cookie, "x-forwarded-for": `10.3.0.${++ip}` } }));
  const said = await res.json();
  await quiet();
  return { status: res.status, ...said };
}
const mine = async (cookie: string) => (await mineRoute(new Request("http://localhost/api/hospital-ads/booking", { headers: { cookie } }))).json();
const only = async () => (await readLead((await leadRows())[0].id))!;
async function panel(body: object) {
  const res = await panelRoute(new Request("http://localhost/api/team/panel", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", cookie: `${TEAM_COOKIE}=${newSession()}; invictus_me=Sushil` } }));
  await quiet();
  return { status: res.status, ...(await res.json()) };
}
const toVisitor = () => mails.filter((m) => m.to[0] === "meena@example.com");
const toTeam = () => mails.filter((m) => m.to[0] === "owner@example.com");

test("the form: every wrong box is named at once, and nothing is saved", async () => {
  const empty = await form({});
  assert.equal(empty.status, 400);
  assert.deepEqual(Object.keys(empty.problems).sort(), ["consent", "email", "hospital", "name", "phone"]);
  for (const [k, v] of [["phone", "12345"], ["phone", "+1 415 555 0100"], ["email", "meena@"], ["website", "not a site"], ["consent", false]] as const) {
    assert.deepEqual(Object.keys((await form({ ...good, [k]: v })).problems), [k], `${k}: ${v}`);
  }
  assert.equal((await form({ ...good, company_fax: "x" })).status, 400, "a robot fills the hidden box");
  assert.equal((await leadRows()).length, 0);
});
test("the form: Indian mobiles in any shape, and a website with, without or no https", async () => {
  for (const phone of ["9876543210", "+91 98765 43210", "09876543210", "91-98765-43210"]) {
    assert.equal((await form({ ...good, phone })).created, true, phone);
    assert.ok((await leadRows()).every((r) => r.lead.phone === "+919876543210"));
  }
  assert.equal((await form({ ...good, hospital: "No Site", website: "" })).created, true);
  assert.equal((await form({ ...good, hospital: "With https", website: "https://with.example" })).created, true);
  const rows = await leadRows();
  assert.equal(rows.find((r) => r.lead.hospital === "No Site")!.lead.website, "");
  assert.match(rows.find((r) => r.lead.hospital === "With https")!.lead.website, /^https:\/\/with\.example/);
});
test("a lead is saved at once with its type and ad, and sending again changes the same lead", async () => {
  const ads = { utm_source: "google", utm_medium: "cpc", utm_campaign: "chennai", utm_content: "a1", utm_term: "ads audit", utm_id: "7", gclid: "g-1", fbclid: "f-1" };
  const first = await form({ ...good, ...ads });
  assert.equal(first.created, true);
  assert.match(first.full, /HttpOnly; SameSite=Lax/);
  let r = await only();
  assert.deepEqual([typeOf(r), noTimePicked((await leadRows())[0]), r.stage], ["ads", true, "new"]);
  for (const [k, v] of Object.entries(ads)) assert.equal(r.lead[k as keyof typeof r.lead], v, k);
  assert.equal(toVisitor().length, 0, "no email before a time is picked");
  assert.deepEqual(toTeam().map((m) => m.subject), ["New ads audit: Test Hospital"]);

  const again = await form({ ...good, hospital: "Test Hospital Two" }, first.cookie);
  assert.equal(again.created, false);
  assert.equal((await leadRows()).length, 1);
  r = await only();
  assert.deepEqual([r.lead.hospital, r.lead.gclid], ["Test Hospital Two", "g-1"], "the ad they came from is kept");
});
test("the form is limited to ten tries from one place", async () => {
  for (let i = 0; i < 10; i++) assert.equal((await form(good, "", "10.9.9.9")).status, 200);
  assert.equal((await form(good, "", "10.9.9.9")).status, 429);
});
test("booking: one real call, the right emails, and a calendar file with the meeting link", async () => {
  const { cookie } = await form(good);
  mails.length = 0;
  const start = at(0, "11:30");
  const got = await booking(cookie, { start, zone: "Asia/Kolkata" });
  assert.deepEqual([got.status, got.made, got.booked.start, got.booked.meet, got.booked.canMove], [200, true, start, true, true]);
  assert.match(got.booked.join, /^https:\/\//);
  assert.deepEqual(calendly.active(), [start]);
  assert.equal((await mine(cookie)).booked.emailed, true);
  assert.equal(noTimePicked((await leadRows())[0]), false);

  assert.equal(toVisitor().length, 1);
  assert.match(toTeam()[0].subject, /^Ads audit call booked: Test Hospital/);
  for (const part of ["laptop", "ad account open", "enquired, booked and walked in", "don’t send patient names", got.booked.join]) assert.ok(toVisitor()[0].text.includes(part), part);
  assert.ok(!/website/i.test(toVisitor()[0].subject));

  // A double tap or a second tab gets the same call.
  const twice = await Promise.all([booking(cookie, { start }), booking(cookie, { start: at(1, "11:30") })]);
  assert.deepEqual(twice.map((t) => [t.booked.start, t.made]), [[start, false], [start, false]]);
  assert.equal(calendly.booked.length, 1);
  assert.equal(toVisitor().length, 1);

  const file = await calendarRoute(new Request("http://localhost/api/booking/calendar?type=ads", { headers: { cookie } }));
  assert.equal(file.status, 200);
  const ics = (await file.text()).replace(/\r\n /g, "");
  assert.ok(ics.includes(`DTSTART:${start.replace(/[-:]|\.000/g, "")}`), ics);
  assert.ok(ics.includes(got.booked.join));
});
test("two taps at the same moment make one call", async () => {
  const { cookie } = await form(good);
  await Promise.all([booking(cookie, { start: at(0, "11:30") }), booking(cookie, { start: at(0, "11:30") })]);
  assert.equal(calendly.active().length, 1);
  assert.equal(toVisitor().length, 1);
});
test("booking without details, in the past, or with odd input is refused", async () => {
  assert.equal((await booking("", { start: at(0, "11:30") })).error, "details");
  const { cookie } = await form(good);
  for (const start of ["2020-01-01T06:00:00.000Z", "tomorrow", 5, null]) assert.equal((await booking(cookie, { start })).status, 400);
  // A website check's cookie doesn't open this, and this one doesn't open the website check's booking.
  assert.equal((await booking(cookie.replace("invictus_ads", "invictus_visit"), { start: at(0, "11:30") })).error, "details");
  const other = await websiteBook(new Request("http://localhost/api/booking", { method: "POST", body: JSON.stringify({ start: at(0, "11:30") }), headers: { cookie } }));
  assert.equal(other.ok, false);
  assert.equal(calendly.booked.length, 0);
});
test("a time that was just taken: said so, nothing booked, no email, and another time works", async () => {
  const { cookie } = await form(good);
  mails.length = 0;
  calendly.mode = "taken";
  const no = await booking(cookie, { start: at(0, "11:30") });
  assert.deepEqual([no.status, no.error], [409, "taken"]);
  assert.equal((await mine(cookie)).booked, null);
  assert.equal(mails.length, 0);
  calendly.mode = "ok";
  assert.equal((await booking(cookie, { start: at(0, "14:00") })).status, 200);
});
test("Calendly down: the times and the booking both say so, and the lead stays", async () => {
  const { cookie } = await form(good);
  calendly.mode = "error";
  forgetTimes();
  const times = await timesRoute(new Request(`http://localhost/api/booking?month=${monday.slice(0, 7)}&type=ads`));
  assert.equal(times.ok, false);
  assert.equal((await booking(cookie, { start: at(0, "11:30") })).ok, undefined);
  assert.equal((await mine(cookie)).booked, null);
  assert.equal((await leadRows()).length, 1);
});
test("email refused: the call stands, the page doesn't claim an email, and the panel shows it", async () => {
  const { cookie } = await form(good);
  mailCode = 403;
  assert.equal((await booking(cookie, { start: at(0, "11:30") })).status, 200);
  assert.equal((await mine(cookie)).booked.emailed, false);
  assert.ok(liveCall(await only())!.mail!.some((m) => m.to === "visitor" && m.state === "failed"));
  // "Try again" in the panel sends it once the cause is gone.
  mailCode = 200;
  mails.length = 0;
  const r = await only();
  await panel({ do: "again-mail", id: r.id, call: liveCall(r)!.id });
  assert.equal(toVisitor().length, 1);
  assert.equal((await mine(cookie)).booked.emailed, true);
});
test("without a sender on our own domain, visitors are not emailed and the page doesn't claim it", async () => {
  delete process.env.LEAD_EMAIL_FROM;
  try {
    const { cookie } = await form(good);
    mails.length = 0;
    assert.equal((await booking(cookie, { start: at(0, "11:30") })).status, 200);
    assert.equal((await mine(cookie)).booked.emailed, false);
    assert.equal(toVisitor().length, 0);
    assert.equal(toTeam().length, 1);
  } finally {
    process.env.LEAD_EMAIL_FROM = "Audit <audit@example.com>";
  }
});
test("the visitor changes the time: the same booking moves, and the old time is free again", async () => {
  const { cookie } = await form(good);
  await booking(cookie, { start: at(0, "11:30") });
  mails.length = 0;
  const got = await booking(cookie, { start: at(1, "14:00"), move: true });
  assert.deepEqual([got.status, got.booked.start], [200, at(1, "14:00")]);
  assert.deepEqual(calendly.active(), [at(1, "14:00")]);
  assert.equal((await only()).calls.filter((c) => c.state === "up").length, 1);
  assert.match(toVisitor()[0].subject, /has moved/);
  assert.match(toTeam()[0].subject, /^Ads audit call moved/);
  // The new time is taken: the old one stays.
  calendly.mode = "taken";
  assert.equal((await booking(cookie, { start: at(2, "14:00"), move: true })).status, 409);
  assert.deepEqual(calendly.active(), [at(1, "14:00")]);
  assert.equal((await mine(cookie)).booked.start, at(1, "14:00"));
});
test("the team moves and cancels an ads audit call: the visitor gets the ads audit emails", async () => {
  const { cookie } = await form(good);
  await booking(cookie, { start: at(0, "11:30") });
  let r = await only(), c = liveCall(r)!;
  mails.length = 0;
  assert.equal((await panel({ do: "change", id: r.id, change: { do: "edit", call: c.id, rev: c.rev, start: at(1, "11:30"), how: c.how, who: c.who, note: "", tell: true } })).status, 200);
  assert.match(toVisitor()[0].subject, /^Your free ads audit has moved/);
  r = await only();
  c = liveCall(r)!;
  assert.match(c.tell!, /audit/i);
  mails.length = 0;
  assert.equal((await panel({ do: "change", id: r.id, change: { do: "cancel", call: c.id, rev: c.rev, reason: "They asked", tell: false } })).status, 200);
  assert.match(toVisitor()[0].subject, /^Your free ads audit is cancelled/);
  assert.equal((await mine(cookie)).booked, null);
  assert.deepEqual(calendly.active(), []);
});
test("a website check still gets no email of its own, and stays a website check", async () => {
  const { record } = await createLead({ name: "Asha", hospital: "Old Shop", website: "https://old.example/", industry: "health", industry_other: "", email: "meena@example.com", phone: "+919876543211", utm_source: "", utm_campaign: "", utm_content: "", fbclid: "" }, null);
  await quiet();
  mails.length = 0;
  assert.equal(typeOf(record), "website");
  assert.equal((await panel({ do: "change", id: record.id, change: { do: "book", start: at(0, "11:30"), how: "phone", who: "Sushil", note: "", tell: false } })).status, 200);
  assert.equal(toVisitor().length, 0);
  assert.match(toTeam()[0].subject, /^Call booked: Old Shop/);
  assert.equal((await panel({ do: "ads", id: record.id, key: "b_live", value: true })).status >= 400, true, "audit notes are for ads audits only");
});
test("the team's notes are saved one by one, and only the ones we know", async () => {
  await form(good);
  const { id } = await only();
  const put = (key: unknown, value: unknown) => panel({ do: "ads", id, key, value });
  for (const [k, v] of [["b_live", true], ["b_notes", "Two ads live"], ["q_runs", "An agency"], ["f_google", "Broad words"], ["x_google", "Add exact words"], ["fixes", "First\nSecond"], ["outcome", "help"]] as const) assert.equal((await put(k, v)).status, 200, k);
  await put("q_enquired", "Ravi 120");
  assert.equal((await put("test_done", true)).status >= 400, true, "no test enquiry without permission");
  await put("test_ok", true);
  assert.equal((await put("test_done", true)).status, 200);
  await put("test_ok", false);
  for (const [k, v] of [["__proto__", "x"], ["nope", "x"], ["b_live", "yes"], ["outcome", "won"], [5, true]] as const) assert.equal((await put(k, v)).status >= 400, true, String(k));
  const a = (await only()).ads!;
  assert.deepEqual([a.b_live, a.b_notes, a.q_enquired, a.test_ok, a.test_done, a.fixes, a.outcome], [true, "Two ads live", "120", false, false, "First\nSecond", "help"]);
  assert.equal(withAnswer(undefined, "f_counting", "x".repeat(9000))!.f_counting!.length, 4000);
});
test("the panel tells the two types apart", async () => {
  await form(good);
  const rows = await leadRows();
  assert.equal(rows.filter(FILTERS["No time picked"]).length, 1);
  assert.match(sheet(rows), /"Type"\r\n.*"Ads audit"/);
  assert.match(firstMessage(rows[0], "Sushil", DEFAULTS, Date.now()), /free audit of Test Hospital’s Google and Meta ads/);
  const added = await panel({ do: "add", type: "ads", name: "Ravi", hospital: "Phoned In", phone: "9876500000", email: "", website: "", industry: "health" });
  assert.equal(added.status, 200);
  assert.equal(typeOf((await readLead(added.added))!), "ads");
});
test("an ads audit can have its own Calendly event type", async () => {
  process.env.CALENDLY_ADS_EVENT_TYPE = "ADS";
  const { cookie } = await form(good);
  await booking(cookie, { start: at(0, "11:30") });
  assert.match(String(calendly.booked[0].event_type), /ADS$/);
});
test("the page's own words: six groups, a period beside every result, no hospital names", () => {
  assert.equal(CHECKLIST.length, 6);
  for (const c of [MAIN_CASE, ...CASES]) assert.ok(/month|week|day|year/i.test(JSON.stringify(c)), JSON.stringify(c));
});
