// Calls, emails and the calendar, with stand-ins for Calendly, Google and Resend.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { POST as bookRoute } from "../app/api/booking/route";
import { POST as newsRoute } from "../app/api/calendly/route";
import { GET as morning } from "../app/api/cron/morning/route";
import { GET as googleBack } from "../app/api/google/callback/route";
import { POST as leadRoute } from "../app/api/lead/route";
import { GET as panelGet, POST as panelPost } from "../app/api/team/panel/route";
import { forgetTimes, signLikeCalendly } from "../lib/calendly";
import { housekeeping, settle, syncLead } from "../lib/changes";
import { blocked, cameIn, DEFAULTS, find, liveCall, queue, results, sheet, startsOn, stateOf, upgrade, yearsOf, type Call, type Row } from "../lib/crm";
import { allToGoogle } from "../lib/changes";
import { connect, connectUrl, disconnect } from "../lib/google";
import { pace, quiet } from "../lib/later";
import { change, createLead, leadRows, readLead } from "../lib/lead";
import { changeSettings } from "../lib/settings";
import { newSession, TEAM_COOKIE } from "../lib/team";
import { addDays, dayKey, hhmmOf, istTime, mondayOf, shortTime } from "../lib/times";
import { startCalendly, type FakeCalendly } from "./calendly";
import { startGoogle, type FakeGoogle } from "./google";

const folder = mkdtempSync(path.join(tmpdir(), "panel-"));
let calendly: FakeCalendly, google: FakeGoogle, resend: http.Server;
const mails: { subject: string; text: string; html: string; key: string; to: string[] }[] = [];
let mailCode = 200;
const monday = addDays(mondayOf(dayKey(new Date().toISOString())), 14);
const at = (n: number, t: string) => istTime(addDays(monday, n), t);

before(async () => {
  Object.assign(process.env, { DATA_DIR: folder, TEAM_PASSWORD: "test only 12345", LEAD_EMAIL_TO: "owner@example.com", RESEND_API_KEY: "test", SITE_URL: "http://localhost:3417", GOOGLE_CLIENT_ID: "app", GOOGLE_CLIENT_SECRET: "app-secret", CRON_SECRET: "0123456789abcdef-test" });
  calendly = await startCalendly();
  google = await startGoogle();
  resend = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => {
      if (mailCode === 200) mails.push({ key: String(req.headers["idempotency-key"]), ...JSON.parse(body) });
      res.writeHead(mailCode).end(JSON.stringify(mailCode === 200 ? { id: "1" } : { message: "Not allowed" }));
    });
  });
  await new Promise<void>((ok) => resend.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { CALENDLY_API_URL: calendly.url, GOOGLE_API_URL: google.url, GOOGLE_OAUTH_URL: google.url, GOOGLE_ACCOUNTS_URL: google.url, RESEND_API_URL: `http://127.0.0.1:${(resend.address() as AddressInfo).port}` });
});
beforeEach(async () => {
  await quiet();
  for (const f of readdirSync(folder)) rmSync(path.join(folder, f), { recursive: true });
  Object.assign(pace, { undo: 0, retry: [1, 1], link: 1 });
  Object.assign(calendly, { mode: "ok", stuck: false, reasons: [] });
  Object.assign(google, { mode: "ok", email: "owner@example.com" });
  google.events.clear();
  calendly.clear();
  forgetTimes();
  mails.length = 0;
  mailCode = 200;
  delete process.env.LEAD_WEBHOOK_URL;
  delete process.env.CALENDLY_TOKEN;
  process.env.CALENDLY_EVENT_TYPE = "ABC";
  await changeSettings(() => ({ ...DEFAULTS, team: [{ name: "Sushil", admin: true }, { name: "Teammate 1" }] }));
});
after(() => {
  for (const s of [calendly, google, resend]) s.close();
  rmSync(folder, { recursive: true });
});

const calendlyOn = () => void (process.env.CALENDLY_TOKEN = "test-token");
const googleOn = async () => assert.equal(await connect("good", new URL(connectUrl()).searchParams.get("state")!), "ok");
const cookie = (me = "Sushil") => `${TEAM_COOKIE}=${newSession()}; invictus_me=${encodeURIComponent(me)}`;
async function post(body: object, me = "Sushil", wait = true) {
  const res = await panelPost(new Request("http://localhost/api/team/panel", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", cookie: cookie(me) } }));
  if (wait) await quiet();
  return { status: res.status, ...((await res.json()) as any) };
}
const doIt = (id: string, c: object, me?: string, wait?: boolean) => post({ do: "change", id, change: c }, me, wait);
let phones = 0;
const details = (over: object = {}) => ({ name: "Dr. Kavin", hospital: "Annai Hospital", website: "https://annai.example/", industry: "health" as const, industry_other: "", email: "kavin@example.com", phone: `+91987650${String(1000 + ++phones)}`, utm_source: "", utm_campaign: "", utm_content: "", fbclid: "", ...over });
const newLead = async (over: object = {}) => {
  const { record } = await createLead(details(over), null);
  mails.length = 0;
  return record.id;
};
const call = async (id: string) => liveCall((await readLead(id))!) as Call;
const book = (start: string, over: object = {}) => ({ do: "book", start, how: "meet", who: "Sushil", note: "", tell: true, ...over });
const edit = (c: Call, start: string, over: object = {}) => ({ do: "edit", call: c.id, rev: c.rev, start, how: c.how, who: c.who, note: c.note ?? "", tell: true, ...over });
const subjects = () => mails.map((m) => m.subject.split(":")[0]);
/** Calendly's own message about something that happened there. */
async function news(event: string, uri: string, more: object = {}) {
  const body = JSON.stringify({ event, payload: { uri, email: "kavin@example.com", name: "Dr. Kavin", scheduled_event: { event_type: "https://api.calendly.com/event_types/ABC" }, ...more } });
  const res = await newsRoute(new Request("http://localhost/api/calendly", { method: "POST", body, headers: { "calendly-webhook-signature": signLikeCalendly(body) } }));
  await quiet();
  return res.status;
}
/** A visitor who left details, with the cookie of their visit. */
async function visitor() {
  const res = await leadRoute(new Request("http://localhost/api/lead", { method: "POST", body: JSON.stringify({ ...details(), consent: true }), headers: { "x-forwarded-for": `10.1.0.${++phones}` } }));
  const mine = res.headers.get("set-cookie")!.split(";")[0];
  const id = (await leadRows())[0].id;
  mails.length = 0;
  return { id, books: async (start: string) => {
    const r = await bookRoute(new Request("http://localhost/api/booking", { method: "POST", body: JSON.stringify({ start }), headers: { cookie: mine } }));
    await quiet();
    return r.json();
  }, widget: async (uri: string) => {
    const r = await bookRoute(new Request("http://localhost/api/booking", { method: "POST", body: JSON.stringify({ widget: uri }), headers: { cookie: mine } }));
    await quiet();
    return r.json();
  } };
}
/** Puts a call in the past, as if time had gone by. */
const makePast = (id: string) => change(id, (r) => ({ ...r, calls: r.calls.map((c) => ({ ...c, start: istTime(addDays(dayKey(new Date().toISOString()), -2), "11:30"), end: istTime(addDays(dayKey(new Date().toISOString()), -2), "12:00") })) }));

test("adding by hand: saved with its stage, history, one email and one calendar event with a Meet link", async () => {
  await googleOn();
  const id = await newLead();
  const said = await doIt(id, book(at(0, "11:30"), { note: "Bring the menu" }));
  assert.equal(said.status, 200);
  const r = (await readLead(id))!, c = await call(id);
  assert.deepEqual([r.stage, r.status, c.start, c.how, c.who, c.calendly, c.note], ["booked", "booked", at(0, "11:30"), "meet", "Sushil", undefined, "Bring the menu"]);
  assert.match(r.history.at(-1)!.what, /^Call booked for .*11:30 am, on Google Meet, with Sushil$/);
  assert.equal(r.history.at(-1)!.by, "Sushil");
  assert.match(c.tell!, /^Hi Dr\. Kavin, your website call with Invictus is on Monday, .* at 11:30 am, on Google Meet\./);
  assert.equal(c.join, "https://meet.google.com/abc-defg-hij");
  assert.equal(google.live().length, 1);
  const e = google.live()[0];
  assert.deepEqual([e.summary, e.start.timeZone, e.attendees, e.reminders.overrides.map((o: any) => o.minutes)], ["Website call: Annai Hospital (Dr. Kavin)", "Asia/Kolkata", undefined, [1440, 15]]);
  assert.ok(e.description.includes("Bring the menu") && e.description.includes(`/team/lead/${id}`));
  assert.deepEqual(mails.map((m) => m.subject), [`Call booked: Annai Hospital, ${shortTime(at(0, "11:30"))}`]);
  for (const part of ["Dr. Kavin", "https://wa.me/", "tel:+91", "https://annai.example/", "https://meet.google.com/abc-defg-hij", "India time", `/team/lead/${id}`]) assert.ok(mails[0].html.includes(part), part);
  assert.deepEqual(mails[0].to, ["owner@example.com"], "clients are never emailed");
});

test("moving a call in the panel: same event, one email, linked to the old time", async () => {
  await googleOn();
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  const first = await call(id);
  await doIt(id, edit(first, at(1, "15:00"), { who: "Teammate 1" }));
  const c = await call(id);
  assert.equal((await readLead(id))!.calls.length, 1, "a move is one appointment");
  assert.deepEqual([c.id, c.start, c.was?.map((w) => w.start), c.who], [first.id, at(1, "15:00"), [at(0, "11:30")], "Teammate 1"]);
  assert.match(c.tell!, /is now on Tuesday, .* This replaces the old time\./);
  assert.deepEqual(subjects(), ["Call booked", "Call moved"]);
  assert.match(mails[1].subject, /now Tue \d+ \w{3}, 3:00 pm$/);
  assert.ok(mails[1].text.includes("Old time") && mails[1].text.includes("11:30 am"));
  assert.equal(google.events.size, 1, "the same event is changed");
  assert.deepEqual([google.live()[0].start.dateTime, google.live()[0].summary], [at(1, "15:00"), "Website call: Annai Hospital (Dr. Kavin), with Teammate 1"]);
});

test("moving a Calendly call: books the new time, then cancels the old one, and Google is left to Calendly", async () => {
  calendlyOn();
  await googleOn();
  const v = await visitor();
  await v.books(at(0, "11:30"));
  const c = await call(v.id);
  assert.ok(c.calendly);
  await doIt(v.id, edit(c, at(1, "14:00"), { note: "Only for us" }));
  const now = await call(v.id);
  assert.deepEqual(calendly.active().filter((s) => s === at(0, "11:30") || s === at(1, "14:00")), [at(1, "14:00")]);
  assert.notEqual(now.calendly!.invitee, c.calendly!.invitee);
  assert.match(calendly.reasons[0], /has moved to .*2:00 pm, India time/);
  assert.ok(!JSON.stringify(calendly.booked).includes("Only for us"), "the team's note stays with the team");
  assert.equal(google.events.size, 0, "Calendly adds its own calls");
  assert.equal(now.calendly!.inGoogle, true);
  // Calendly reports the move as a cancellation and a new booking. That is old news.
  await news("invitee.canceled", c.calendly!.invitee);
  await news("invitee.created", now.calendly!.invitee);
  assert.deepEqual(subjects(), ["Call booked", "Call moved"]);
  assert.equal((await leadRows()).length, 1);
  calendly.cancel();
});

test("a new time that Calendly won't book changes nothing and says why", async () => {
  calendlyOn();
  const v = await visitor();
  await v.books(at(0, "11:30"));
  const c = await call(v.id);
  pace.undo = 60;
  const held = await doIt(v.id, edit(c, at(2, "14:00")), undefined, false);
  assert.equal(held.status, 200);
  calendly.mode = "taken"; // someone takes it while we wait
  await quiet();
  const r = (await readLead(v.id))!;
  assert.deepEqual([liveCall(r)!.start, r.pending], [at(0, "11:30"), undefined]);
  assert.match(r.failed!.text, /^The call was not moved\. That time was just taken in Calendly\. The old time still stands\.$/);
  assert.match(r.failed!.link!, /^https:\/\/calendly\.com\/reschedulings\//);
  assert.deepEqual(subjects(), ["Call booked"]);
  assert.ok(calendly.active().includes(at(0, "11:30")));
  calendly.cancel();
});

test("an old Calendly call that won't cancel: the new time is kept, with a warning and Try again", async () => {
  calendlyOn();
  const v = await visitor();
  await v.books(at(0, "17:00"));
  calendly.stuck = true;
  await doIt(v.id, edit(await call(v.id), at(1, "17:00")));
  const c = await call(v.id);
  assert.deepEqual([c.start, c.leftover?.start], [at(1, "17:00"), at(0, "17:00")]);
  assert.equal((await post({ do: "again-calendly", id: v.id, call: c.id })).status, 502);
  calendly.stuck = false;
  assert.equal((await post({ do: "again-calendly", id: v.id, call: c.id })).status, 200);
  assert.equal((await call(v.id)).leftover, undefined);
  assert.ok(!calendly.active().includes(at(0, "17:00")));
  assert.deepEqual(subjects(), ["Call booked", "Call moved"]);
  calendly.cancel();
});

test("taken times, days off, Sundays and past times are refused; two people can share a time", async () => {
  const a = await newLead(), b = await newLead(), c = await newLead();
  await doIt(a, book(at(0, "11:30")));
  const error = async (id: string, change: object) => (await doIt(id, change)).error;
  assert.match(await error(b, book(at(0, "11:30"))), /already taken/);
  assert.equal(await error(b, book(at(0, "11:30"), { who: "Teammate 1" })), undefined);
  await changeSettings((s) => ({ ...s, off: [addDays(monday, 3)] }));
  assert.match(await error(c, book(at(3, "11:30"))), /day off/);
  assert.match(await error(c, book(at(6, "11:30"))), /day off/);
  assert.match(await error(c, book(at(0, "17:30"))), /outside your call hours/);
  assert.match(await error(c, book(istTime(addDays(monday, -21), "11:30"))), /has passed/);
  assert.match(await error(c, book("soon"))!, /Pick a day/);
  assert.match(await error(c, book(at(1, "11:30"), { who: "Nobody" })), /who takes/);
  // Moving to someone who is busy then, without changing the time
  assert.match(await error(a, edit(await call(a), at(0, "11:30"), { who: "Teammate 1" })), /already has a call/);
  assert.deepEqual(startsOn({ ...DEFAULTS, len: 45 }, monday).slice(-1), ["16:30"]);
  assert.equal(blocked({ ...DEFAULTS, len: 45 }, [{ id: "x", start: at(0, "11:00"), end: at(0, "11:45"), who: "Sushil" }], { start: at(0, "11:30"), who: "Sushil" }), "taken");
});

test("cancelling: back to Contacted, never counted as booked, event and Calendly booking gone, one email", async () => {
  await googleOn();
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  const c = await call(id);
  await doIt(id, { do: "cancel", call: c.id, rev: c.rev, reason: "They asked", tell: false });
  const r = (await readLead(id))!;
  assert.deepEqual([r.stage, r.status, r.calls[0].state, r.calls[0].reason, r.calls[0].cancelledBy], ["contacted", "no_booking", "cancelled", "They asked", "Sushil"]);
  assert.equal(results(await leadRows(), 30).calls, 0);
  assert.equal(google.live().length, 0);
  assert.deepEqual(subjects(), ["Call booked", "Call cancelled"]);
  for (const part of ["Reason: They asked", "Cancelled by: Sushil"]) assert.ok(mails[1].text.includes(part));
  // In Calendly, the person never reads our own reason.
  calendlyOn();
  const v = await visitor();
  await v.books(at(2, "11:30"));
  await doIt(v.id, { do: "lost", on: true });
  assert.deepEqual([(await readLead(v.id))!.calls[0].reason, (await readLead(v.id))!.stage], ["Not a fit", "contacted"]);
  assert.ok(!calendly.reasons.join().includes("Not a fit"));
  assert.ok(!calendly.active().includes(at(2, "11:30")));
});

test("undo inside 6 seconds: no email, no calendar event, nothing in Calendly", async () => {
  calendlyOn();
  await googleOn();
  const v = await visitor();
  await v.books(at(0, "11:30"));
  const sent = mails.length, made = calendly.booked.length;
  pace.undo = 6_000;
  const { undo, snapshot } = await doIt(v.id, edit(await call(v.id), at(1, "14:00")), undefined, false);
  assert.ok(undo.until - Date.now() > 5_000);
  assert.equal(snapshot.rows.find((r: Row) => r.id === v.id).calls[0].start, at(1, "14:00"), "the panel shows it at once");
  assert.equal((await settle(v.id, undo.id))!.pending!.id, undo.id, "nothing happens before the time is over");
  assert.equal((await post({ do: "undo", id: v.id, pending: undo.id }, "Sushil", false)).status, 200);
  const r = (await readLead(v.id))!;
  assert.deepEqual([liveCall(r)!.start, r.pending, mails.length, calendly.booked.length, google.events.size], [at(0, "11:30"), undefined, sent, made, 0]);
  assert.equal((await post({ do: "undo", id: v.id, pending: undo.id }, "Sushil", false)).status, 409);
  pace.undo = 0;
  calendly.cancel();
});

test("a change left behind by a stopped server is finished once", async () => {
  const id = await newLead();
  await change(id, (r) => ({ ...r, pending: { id: "p1", at: new Date().toISOString(), until: Date.now() - 10_000, by: "Sushil", callId: "c1", len: 30, change: book(at(0, "11:30")) as any } }));
  await Promise.all([housekeeping(await leadRows()), housekeeping(await leadRows())]);
  assert.equal((await readLead(id))!.calls.length, 1);
  assert.deepEqual(subjects(), ["Call booked"]);
});

test("they didn't come: kept in the record, then booked again once", async () => {
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  await makePast(id);
  assert.equal(stateOf((await leadRows())[0]).text, "Did they come?");
  const old = await call(id);
  assert.match((await doIt(id, edit(old, at(1, "11:30")))).error, /over/);
  assert.match((await doIt(id, book(at(1, "11:30"), { replaces: old.id }))).error, /what happened/);
  await doIt(id, { do: "outcome", call: old.id, rev: old.rev, state: "missed" });
  assert.deepEqual([queue(await leadRows())[0].kind, (await readLead(id))!.stage], ["missed", "contacted"]);
  await doIt(id, book(at(1, "11:30"), { replaces: old.id, outcome: "missed" }));
  const r = (await readLead(id))!;
  assert.deepEqual(r.calls.map((c) => [c.state, c.replaces]), [["missed", undefined], ["up", old.id]]);
  assert.equal(queue(await leadRows()).length, 0);
  const twice = await doIt(id, book(at(2, "11:30"), { replaces: old.id }));
  assert.deepEqual([twice.status, twice.newer], [409, true]);
});

test("two people: the second one sees the newer version", async () => {
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  const seen = await call(id);
  await doIt(id, edit(seen, at(1, "11:30")), "Sushil");
  const second = await doIt(id, edit(seen, at(2, "11:30")), "Teammate 1");
  assert.deepEqual([second.status, second.newer, second.snapshot.rows[0].calls[0].start], [409, true, at(1, "11:30")]);
  pace.undo = 5_000;
  const now = await call(id);
  const held = await doIt(id, edit(now, at(3, "11:30")), "Sushil", false);
  assert.match((await doIt(id, edit(now, at(4, "11:30")), "Teammate 1", false)).error, /Sushil is changing this call/);
  // The time of a waiting change is already taken for everyone else.
  assert.match((await doIt(await newLead(), book(at(3, "11:30")), "Teammate 1", false)).error, /already taken/);
  await post({ do: "undo", id, pending: held.undo.id }, "Sushil", false);
  pace.undo = 0;
});

test("stages: Won needs an amount, a live call blocks New, and a follow-up date hides the lead until then", async () => {
  const id = await newLead();
  const error = async (c: object) => (await doIt(id, c)).error;
  assert.match(await error({ do: "stage", stage: "won" }), /amount/);
  assert.match(await error({ do: "stage", stage: "booked" }), /Book a call/);
  await doIt(id, book(at(0, "11:30")));
  assert.match(await error({ do: "stage", stage: "new" }), /Cancel the call/);
  await doIt(id, { do: "stage", stage: "won", amount: 89999 });
  const r = results(await leadRows(), 30);
  assert.deepEqual([r.clients, r.won, r.calls], [1, 89999, 1]);
  const f = await newLead();
  const today = dayKey(new Date().toISOString());
  assert.match((await doIt(f, { do: "follow", day: today })).error, /after today/);
  await doIt(f, { do: "follow", day: addDays(today, 3) });
  const rows = await leadRows();
  assert.equal(queue(rows).length, 0);
  assert.deepEqual(queue(rows, Date.now() + 3 * 86_400_000).map((n) => [n.kind, n.row.id]), [["follow", f]]);
});

test("the visitor books, moves and cancels: one email each, however often Calendly says so", async () => {
  calendlyOn();
  await googleOn();
  const v = await visitor();
  await v.books(at(0, "11:30"));
  const { invitee } = (await call(v.id)).calendly!;
  await news("invitee.created", invitee);
  const m = calendly.move(at(1, "14:00"));
  // In the wrong order, and twice, at the same moment
  await Promise.all([news("invitee.created", m.now, { old_invitee: m.old }), news("invitee.canceled", m.old, { rescheduled: true, new_invitee: m.now }), news("invitee.canceled", m.old, { rescheduled: true, new_invitee: m.now })]);
  assert.deepEqual([(await call(v.id)).start, (await call(v.id)).was?.[0].by], [at(1, "14:00"), "Visitor"]);
  calendly.cancel(m.now, "Travelling that day");
  await Promise.all([news("invitee.canceled", m.now), news("invitee.canceled", m.now), syncLead(v.id)]);
  await quiet();
  assert.deepEqual(subjects(), ["Call booked", "Call moved", "Call cancelled"]);
  assert.ok(mails[2].text.includes("Travelling that day") && mails[2].text.includes("Cancelled by: Visitor"));
  assert.deepEqual([(await readLead(v.id))!.stage, google.events.size, (await leadRows()).length], ["contacted", 0, 1]);
});

test("a call added by hand and later booked in Calendly leaves one event", async () => {
  await googleOn();
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  assert.equal(google.live().length, 1);
  calendlyOn();
  const uri = calendly.direct(at(0, "11:30"), "KAVIN@example.com");
  await news("invitee.created", uri);
  await news("invitee.created", uri);
  const r = (await readLead(id))!;
  assert.deepEqual([r.calls.length, r.calls[0].calendly?.invitee, google.live().length, (await leadRows()).length], [1, uri, 0, 1]);
  assert.deepEqual(subjects(), ["Call booked"]);
  // Someone new who books straight in Calendly becomes a lead. Other Calendly events are none of our business.
  await news("invitee.created", calendly.direct(at(1, "11:30"), "new@example.com"), { email: "new@example.com", name: "New Person" });
  await news("invitee.created", calendly.direct(at(2, "11:30"), "other@example.com"), { email: "other@example.com", scheduled_event: { event_type: "https://api.calendly.com/event_types/OTHER" } });
  assert.deepEqual((await leadRows()).map((x) => x.lead.name).sort(), ["Dr. Kavin", "New Person"]);
  const bad = await newsRoute(new Request("http://localhost/api/calendly", { method: "POST", body: "{}", headers: { "calendly-webhook-signature": `t=${Math.floor(Date.now() / 1000)},v1=${"0".repeat(64)}` } }));
  assert.equal(bad.status, 401);
});

test("Google is down, then comes back: the event is added once", async () => {
  await googleOn();
  google.mode = "down";
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  assert.deepEqual([(await call(id)).google?.ok, google.live().length, subjects()], [false, 0, ["Call booked"]]);
  google.mode = "ok";
  await Promise.all([post({ do: "again-google", id }), post({ do: "again-google", id })]);
  assert.deepEqual([(await call(id)).google?.ok, google.live().length], [true, 1]);
  // Deleted in Google by hand, then moved here: it comes back, still once.
  google.live()[0].status = "cancelled";
  await doIt(id, edit(await call(id), at(1, "11:30")));
  assert.deepEqual([google.live().length, google.events.size, google.live()[0].start.dateTime], [1, 1, at(1, "11:30")]);
});

test("connecting Google: only the right account, the key is encrypted, upcoming calls are added, past ones aren't", async () => {
  const soon = await newLead(), past = await newLead();
  await doIt(soon, book(at(0, "11:30")));
  await doIt(past, book(at(1, "11:30")));
  await makePast(past);
  const state = () => new URL(connectUrl()).searchParams.get("state")!;
  google.email = "someone.else@example.com";
  assert.equal(await connect("good", state()), "wrong");
  assert.ok(!readdirSync(folder).includes("google-calendar.json") && google.revoked.includes("very-secret-refresh"));
  google.email = "owner@example.com";
  assert.equal(await connect("good", `${Date.now()}.forged`), "failed");
  google.scope = "";
  assert.equal(await connect("good", state()), "permission");
  google.scope = "https://www.googleapis.com/auth/calendar.events";
  const asked = new URL(connectUrl()).searchParams;
  assert.deepEqual([asked.get("scope"), asked.get("access_type")], ["openid email https://www.googleapis.com/auth/calendar.events", "offline"]);
  const res = await googleBack(new Request(`http://localhost/api/google/callback?code=good&state=${encodeURIComponent(state())}`, { headers: { cookie: cookie() } }));
  await quiet();
  assert.match(res.headers.get("location")!, /\/team\/settings\?google=ok$/);
  assert.equal(google.live().length, 1);
  assert.ok(!readFileSync(path.join(folder, "google-calendar.json"), "utf8").includes("very-secret-refresh"));
  const seen = await (await panelGet(new Request("http://localhost/api/team/panel", { headers: { cookie: cookie() } }))).text();
  assert.ok(!/very-secret|app-secret|test-token/.test(seen));
  // The connection ends: one email, and the panel says so. The call itself is safe.
  google.mode = "ended";
  await doIt(soon, edit(await call(soon), at(2, "11:30")));
  await allToGoogle();
  assert.equal(subjects().filter((s) => s === "Google Calendar is disconnected").length, 1);
  assert.equal((await post({ do: "seen", id: soon })).snapshot.conn.google.state, "broken");
  google.mode = "ok";
  await disconnect();
});

test("an email that fails never stops a booking, and the reason is shown", async () => {
  mailCode = 500;
  const id = await newLead();
  await doIt(id, book(at(0, "11:30")));
  const c = await call(id);
  assert.deepEqual([c.mail?.[0].state, c.mail?.[0].why], ["failed", "Resend answered 500: Not allowed"]);
  mailCode = 200;
  await post({ do: "again-mail", id, call: c.id });
  assert.deepEqual([(await call(id)).mail?.[0].state, subjects()], ["sent", ["Call booked"]]);
  await post({ do: "mail-when", kind: "moved", on: false });
  await doIt(id, edit(await call(id), at(1, "11:30")));
  assert.deepEqual(subjects(), ["Call booked"]);
});

test("a call can't be saved in the past, not even through Calendly's own window", async () => {
  calendlyOn();
  const v = await visitor();
  assert.deepEqual(await v.widget(calendly.direct("2020-01-06T06:00:00.000Z", "x@example.com")), { booked: null });
  const r = (await readLead(v.id))!;
  assert.deepEqual([r.calls.length, r.untimed, r.status], [0, true, "booked"]);
  assert.equal(stateOf((await leadRows())[0]).text, "Call booked");
});

test("a visitor can't book over a call that is only in the panel, or on a day off", async () => {
  calendlyOn();
  await doIt(await newLead(), book(at(0, "11:30")));
  const v = await visitor();
  assert.deepEqual(await v.books(at(0, "11:30")), { error: "taken" });
});

test("old leads without the new fields still open", async () => {
  const base = { createdAt: "2026-12-20T06:00:00Z", lead: details(), report: null };
  const booking = { start: "2030-01-07T06:00:00.000Z", end: "2030-01-07T06:30:00.000Z", invitee: "https://api.calendly.com/scheduled_events/ev9/invitees/in9", event: "https://api.calendly.com/scheduled_events/ev9", reschedule: "", meet: true };
  const old = [{ id: "a1", status: "no_booking" }, { id: "b1", status: "asked_whatsapp" }, { id: "c1", status: "booked", booking }, { id: "d1", status: "booked" }, { id: "e1", status: "no_booking", cancelled: "2026-12-22T06:00:00.000Z" }];
  for (const o of old) writeFileSync(path.join(folder, `lead-${o.id}.json`), JSON.stringify({ until: Date.now() + 1e9, value: { ...base, ...o } }));
  const rows = new Map((await leadRows()).map((r) => [r.id, r]));
  assert.deepEqual(old.map((o) => [rows.get(o.id)!.stage, rows.get(o.id)!.calls.length]), [["new", 0], ["new", 0], ["booked", 1], ["booked", 0], ["contacted", 1]]);
  assert.equal(stateOf(rows.get("b1")!).text, "Asked on WhatsApp");
  assert.equal((await readLead("c1"))!.calls[0].calendly!.invitee, booking.invitee);
  assert.deepEqual(upgrade(rows.get("c1")!), rows.get("c1"));
  await doIt("a1", { do: "contacted" });
  assert.equal((await readLead("a1"))!.stage, "contacted");
});

test("Call these first: missed, follow-up, WhatsApp, then new, and the newest first in each", () => {
  const now = Date.parse("2027-01-10T06:00:00Z");
  const row = (id: string, createdAt: string, more: object = {}) => upgrade({ id, createdAt, status: "no_booking", lead: details(), checked: true, fix: 0, review: 0, problems: [], ...more } as any) as Row;
  const c = (state: string, start: string) => [{ id: "c", start, end: start, how: "meet", who: "Sushil", state, rev: 1 }];
  const all = [
    row("new-old", "2027-01-05T06:00:00Z"), row("new-1", "2027-01-08T06:00:00Z"), row("new-2", "2027-01-09T06:00:00Z"), row("asked", "2026-12-28T06:00:00Z", { asked: true }),
    row("later", "2027-01-09T06:00:00Z", { follow: "2027-01-12", asked: true }), row("due", "2026-12-25T06:00:00Z", { follow: "2027-01-10", stage: "contacted" }),
    row("missed", "2026-12-20T06:00:00Z", { stage: "contacted", calls: c("missed", "2027-01-08T06:00:00Z") }), row("coming", "2027-01-09T06:00:00Z", { stage: "booked", calls: c("up", "2027-01-11T06:00:00Z") }),
    row("won", "2027-01-09T06:00:00Z", { stage: "won" }), row("lost", "2027-01-09T06:00:00Z", { lost: true }), row("handled", "2027-01-09T06:00:00Z", { handled: true, stage: "contacted" }),
  ];
  assert.deepEqual(queue(all, now).map((n) => n.row.id), ["missed", "due", "asked", "new-2", "new-1"]);
});

test("spam is kept and can be found, but counts nowhere else", async () => {
  await googleOn();
  const id = await newLead({ hospital: "Junk Shop" });
  await newLead({ hospital: "Real Shop", phone: "9876500001" });
  await doIt(id, { do: "book", start: at(2, "11:30"), how: "phone", who: "Sushil", note: "", tell: false });
  await doIt(id, { do: "spam", on: true });
  const rows = await leadRows(), names = (f: string) => find(rows, "", f).map((r) => r.lead.hospital);
  assert.equal(rows.length, 2);
  assert.deepEqual([names("All"), names("New"), names("Contacted"), names("Spam")], [["Real Shop"], ["Real Shop"], [], ["Junk Shop"]]);
  assert.deepEqual(queue(rows).map((n) => n.row.lead.hospital), ["Real Shop"]);
  assert.deepEqual([results(rows, 30).leads, results(rows, 0).leads], [1, 1]);
  const r = (await readLead(id))!;
  assert.deepEqual([r.calls[0].state, r.calls[0].reason, google.live().length], ["cancelled", "Spam", 0]);
  await doIt(id, { do: "spam", on: false });
  assert.equal(find(await leadRows(), "", "Spam").length, 0);
  assert.equal(find(await leadRows(), "junk", "Contacted").length, 1);
});

test("old leads stay, and can be found by when they came in", async () => {
  const id = await newLead({ hospital: "Old Client" });
  const file = path.join(process.env.DATA_DIR!, `lead-${id}.json`);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(saved.until, undefined);
  // Saved while the rule was 90 days, and that time is over.
  writeFileSync(file, JSON.stringify({ until: Date.now() - 1000, value: { ...saved.value, createdAt: "2024-03-05T06:00:00.000Z", stage: "won", amount: 50000 } }));
  await newLead({ hospital: "New One", phone: "9876500002" });
  const rows = await leadRows(), names = (time: string) => cameIn(rows, time).map((r) => r.lead.hospital);
  assert.deepEqual([names(""), names("30"), names("2024")], [["New One", "Old Client"], ["New One"], ["Old Client"]]);
  assert.equal(yearsOf(rows).at(-1), "2024");
  assert.deepEqual([results(rows, 90).won, results(rows, 0).won, results(rows, 0).from], [0, 50000, "2024-03-05"]);
  assert.equal(results(rows, 0).time.reduce((n, t) => n + t.value, 0), 2);
});

test("India time around midnight", async () => {
  const [day, next] = [monday, addDays(monday, 1)];
  assert.equal(istTime(day, "23:30"), `${day}T18:00:00.000Z`);
  assert.deepEqual([dayKey(istTime(day, "23:30")), dayKey(istTime(next, "00:15"))], [day, next]);
  assert.deepEqual([hhmmOf(istTime(day, "23:30")), hhmmOf(istTime(next, "00:15"))], ["23:30", "00:15"]);
  await googleOn();
  await changeSettings((s) => ({ ...s, len: 15, hours: s.hours.map(() => ["00:00", "23:30"]) }));
  await change(await newLead({ hospital: "Late" }), (r) => ({ ...r, calls: [{ id: "late", start: istTime(day, "23:30"), end: istTime(next, "00:00"), how: "meet", who: "Sushil", state: "up", rev: 1 }] }));
  await change(await newLead({ hospital: "Early" }), (r) => ({ ...r, calls: [{ id: "early", start: istTime(next, "00:15"), end: istTime(next, "00:30"), how: "meet", who: "Sushil", state: "up", rev: 1 }] }));
  await allToGoogle();
  const days = Object.fromEntries(google.live().map((e) => [e.summary.match(/: (\w+)/)![1], dayKey(e.start.dateTime)]));
  assert.deepEqual(days, { Late: day, Early: next });
  assert.match(shortTime(istTime(next, "00:15")), /^Tue .*, 12:15 am$/);
  // A lead that came in at 12:15 am counts on the new day.
  const r = results([upgrade({ id: "x", createdAt: istTime(next, "00:15"), status: "no_booking", lead: details(), problems: [] } as any) as Row], 7, Date.parse(istTime(next, "09:00")));
  assert.deepEqual(r.time.map((t) => t.value), [0, 0, 0, 0, 0, 0, 1]);
});

test("the morning email goes once a day, and only to a caller with the key", async () => {
  const today = dayKey(new Date().toISOString());
  await change(await newLead(), (r) => ({ ...r, follow: today }));
  const get = (key: string) => morning(new Request("http://localhost/api/cron/morning", { headers: { authorization: `Bearer ${key}` } }));
  assert.equal((await get("wrong")).status, 401);
  assert.deepEqual(await (await get(process.env.CRON_SECRET!)).json(), { said: "sent" });
  assert.deepEqual(await (await get(process.env.CRON_SECRET!)).json(), { said: "already sent" });
  assert.deepEqual(mails.map((m) => m.subject), ["Today: 0 calls, 1 to follow up"]);
});

test("every read and change needs the login", async () => {
  const get = (c: string) => panelGet(new Request("http://localhost/api/team/panel", { headers: { cookie: c } }));
  assert.deepEqual([(await get("")).status, (await get(`${TEAM_COOKIE}=1.x`)).status, (await get(cookie())).status], [401, 401, 200]);
  const res = await panelPost(new Request("http://localhost/api/team/panel", { method: "POST", body: JSON.stringify({ do: "notes" }), headers: { "content-type": "application/json" } }));
  assert.equal(res.status, 401);
});

test("adding a lead: a phone number that is already saved is pointed out", async () => {
  const lead = { do: "add", hospital: "Marina Homes", name: "Arvind", phone: "98765 43210", industry: "estate" };
  assert.equal((await post({ ...lead, phone: "123" })).field, "phone");
  const { added } = await post(lead);
  assert.equal((await readLead(added))!.history[0].by, "Sushil");
  assert.deepEqual([(await post(lead)).same.id, (await post({ ...lead, anyway: true })).status], [added, 200]);
  assert.equal(mails.length, 0, "a lead you typed in yourself isn't emailed to you");
  const rows = await leadRows();
  assert.deepEqual([find(rows, "marina").length, find(rows, "98765 43210").length, find(rows, "real est arv").length, find(rows, "zzz").length], [2, 2, 2, 0]);
  const file = sheet([{ ...rows[0], notes: "=HYPERLINK(1)", lead: { ...rows[0].lead, name: 'A "B"' } }]);
  assert.ok(file.startsWith("\uFEFF") && file.includes(`"'=HYPERLINK(1)"`) && file.includes('"A ""B"""') && file.includes('"+91 98765 43210"'));
});

test("settings: hours, team and days off are checked", async () => {
  const hours = [null, ...Array(6).fill(["10:00", "18:00"])];
  assert.equal((await post({ do: "hours", hours, len: 45, off: ["2027-01-01"] })).snapshot.settings.len, 45);
  assert.equal((await post({ do: "hours", hours: [null, ...Array(6).fill(["18:00", "10:00"])], len: 30, off: [] })).status, 400);
  assert.equal((await post({ do: "hours", hours, len: 20, off: [] })).status, 400);
  await doIt(await newLead(), book(at(0, "11:30"), { who: "Teammate 1" }));
  assert.match((await post({ do: "team-remove", name: "Teammate 1" })).error, /still has 1 call/);
  assert.match((await post({ do: "team-remove", name: "Sushil" })).error, /admin/);
});
