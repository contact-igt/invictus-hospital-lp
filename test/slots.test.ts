// Booking straight in the owner's Google Calendar, without Calendly. Google is a stand-in.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { GET as calendarRoute } from "../app/api/booking/calendar/route";
import { GET as timesRoute, POST as websiteBook } from "../app/api/booking/route";
import { GET as mineRoute, POST as bookRoute } from "../app/api/hospital-ads/booking/route";
import { POST as formRoute } from "../app/api/hospital-ads/route";
import { POST as leadRoute } from "../app/api/lead/route";
import { POST as panelRoute } from "../app/api/team/panel/route";
import { DEFAULTS, liveCall, startsOn } from "../lib/crm";
import { connect, connectUrl, eventId, forgetBusy, googleLink } from "../lib/google";
import { pace, quiet } from "../lib/later";
import { change, leadRows, readLead } from "../lib/lead";
import { changeSettings } from "../lib/settings";
import { newSession, TEAM_COOKIE } from "../lib/team";
import { addDays, dayKey, istTime, mondayOf } from "../lib/times";
import { startGoogle, type FakeGoogle } from "./google";

const folder = mkdtempSync(path.join(tmpdir(), "slots-"));
let google: FakeGoogle, ip = 0;
const monday = addDays(mondayOf(dayKey(new Date().toISOString())), 14);
const at = (n: number, t: string) => istTime(addDays(monday, n), t);

before(async () => {
  google = await startGoogle();
  for (const k of ["CALENDLY_TOKEN", "CALENDLY_EVENT_TYPE", "CALENDLY_ADS_EVENT_TYPE", "RESEND_API_KEY", "LEAD_EMAIL_FROM", "LEAD_WEBHOOK_URL"]) delete process.env[k];
  // Nothing may reach the real webhook, so it points at the stand-in.
  Object.assign(process.env, { DATA_DIR: folder, TEAM_PASSWORD: "test only 12345", GOOGLE_CALENDAR_EMAIL: "owner@example.com", SITE_URL: "http://localhost:3417", GOOGLE_CLIENT_ID: "app", GOOGLE_CLIENT_SECRET: "app-secret", GOOGLE_API_URL: google.url, GOOGLE_OAUTH_URL: google.url, GOOGLE_ACCOUNTS_URL: google.url });
});
beforeEach(async () => {
  await quiet();
  for (const f of readdirSync(folder)) rmSync(path.join(folder, f), { recursive: true });
  Object.assign(pace, { undo: 0, retry: [1, 1], link: 1 });
  google.mode = "ok";
  google.events.clear();
  google.told.length = 0;
  forgetBusy();
  await changeSettings(() => ({ ...DEFAULTS, team: [{ name: "Sushil", admin: true }] }));
  assert.equal(await connect("good", new URL(connectUrl()).searchParams.get("state")!), "ok");
});
after(() => {
  google.close();
  rmSync(folder, { recursive: true });
});

const good = { name: "Dr. Meena", phone: "+91 98765 43210", email: "meena@example.com", hospital: "Test Hospital", website: "", consent: true };
async function form(body: object = {}) {
  const res = await formRoute(new Request("http://localhost/api/hospital-ads", { method: "POST", body: JSON.stringify({ ...good, ...body }), headers: { "x-forwarded-for": `10.5.0.${++ip}` } }));
  return res.headers.get("set-cookie")!.split(";")[0];
}
async function booking(cookie: string, body: object) {
  const res = await bookRoute(new Request("http://localhost/api/hospital-ads/booking", { method: "POST", body: JSON.stringify(body), headers: { cookie, "x-forwarded-for": `10.6.0.${++ip}` } }));
  const said = await res.json();
  await quiet();
  return { status: res.status, ...said };
}
async function times(type = "ads", month = monday.slice(0, 7)) {
  forgetBusy();
  const res = await timesRoute(new Request(`http://localhost/api/booking?type=${type}&month=${month}`, { headers: { "x-forwarded-for": `10.7.0.${++ip}` } }));
  return { status: res.status, ...(await res.json()) } as { status: number; times: string[]; booked?: string[]; error?: string };
}
const onDay = async (n: number) => (await times("ads", addDays(monday, n).slice(0, 7))).times.filter((t) => dayKey(t) === addDays(monday, n));
const mine = async (cookie: string) => (await (await mineRoute(new Request("http://localhost/x", { headers: { cookie } }))).json()).booked;
async function panel(body: object) {
  const res = await panelRoute(new Request("http://localhost/api/team/panel", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", cookie: `${TEAM_COOKIE}=${newSession()}; invictus_me=Sushil` } }));
  await quiet();
  return res.status;
}
const busy = (id: string, more: object) => google.events.set(id, { id, start: { dateTime: at(0, "12:00") }, end: { dateTime: at(0, "13:00") }, ...more });
const only = async () => (await readLead((await leadRows())[0].id))!;

test("free times are the call hours, minus what Google shows as busy", async () => {
  const all = startsOn(DEFAULTS, monday).map((t) => istTime(monday, t));
  assert.deepEqual(await onDay(0), all);
  busy("meeting", {});
  busy("odd", { start: { dateTime: at(0, "15:10") }, end: { dateTime: at(0, "15:20") } });
  // None of these take the time away.
  busy("free", { transparency: "transparent", start: { dateTime: at(0, "10:30") }, end: { dateTime: at(0, "11:30") } });
  busy("home", { eventType: "workingLocation", start: { date: monday }, end: { date: addDays(monday, 1) } });
  busy("no", { attendees: [{ self: true, responseStatus: "declined" }], start: { dateTime: at(0, "16:00") }, end: { dateTime: at(0, "17:00") } });
  assert.deepEqual(await onDay(0), all.filter((t) => ![at(0, "12:00"), at(0, "12:30"), at(0, "15:00")].includes(t)));
  // A whole day away, a day off and a Sunday.
  busy("leave", { start: { date: addDays(monday, 1) }, end: { date: addDays(monday, 2) } });
  await changeSettings((s) => ({ ...s, off: [addDays(monday, 2)] }));
  for (const n of [1, 2, 6]) assert.deepEqual(await onDay(n), [], String(n));
});

test("nobody can book in the next two hours, or more than sixty days ahead", async () => {
  await changeSettings((s) => ({ ...s, hours: s.hours.map(() => ["00:00", "23:59"] as [string, string]) }));
  const now = Date.now(), months = [...new Set([0, 1, 2, 3].map((n) => dayKey(new Date(now + n * 28 * 86_400_000).toISOString()).slice(0, 7)))];
  const all = (await Promise.all(months.map((m) => times("ads", m)))).flatMap((t) => t.times ?? []).map((t) => Date.parse(t));
  assert.ok(Math.min(...all) >= now + 2 * 3_600_000 && Math.max(...all) <= Date.now() + 60 * 86_400_000);
  const soon = new Date(Math.ceil((now + 30 * 60_000) / 1_800_000) * 1_800_000).toISOString();
  assert.deepEqual([(await booking(await form(), { start: soon })).error, google.events.size], ["taken", 0]);
});

test("booking: one event with a Meet link, an invitation without our notes, and the time is gone", async () => {
  const cookie = await form(), start = at(0, "11:30");
  await change((await only()).id, (r) => ({ ...r, notes: "PRIVATE budget is low" }));
  const got = await booking(cookie, { start });
  assert.deepEqual([got.status, got.made, got.booked.start, got.booked.meet, got.booked.join, got.booked.emailed], [200, true, start, true, "https://meet.google.com/abc-defg-hij", true]);
  assert.equal(google.live().length, 1);
  const e = google.live()[0], seen = JSON.stringify(e);
  assert.deepEqual([e.start.dateTime, e.attendees[0].email, e.summary], [start, "meena@example.com", "Free ads audit with Invictus Global Tech: Test Hospital"]);
  assert.ok(!/PRIVATE|\/team\/|Phone:/.test(seen), seen);
  assert.ok(seen.includes("ad account open") && seen.includes("don’t send patient names"));
  assert.deepEqual(google.told, ["POST"], "one invitation, and no change right after it");
  assert.ok(!(await onDay(0)).includes(start));
  const twice = await Promise.all([booking(cookie, { start }), booking(cookie, { start: at(1, "11:30") })]);
  assert.deepEqual(twice.map((t) => [t.booked.start, t.made]), [[start, false], [start, false]]);
  assert.equal(google.events.size, 1);
  const ics = (await (await calendarRoute(new Request("http://localhost/x?type=ads", { headers: { cookie } }))).text()).replace(/\r\n /g, "");
  assert.ok(ics.includes("meet.google.com/abc-defg-hij"));
});

test("a time with a real call shows as booked, and the owner's own events are only left out", async () => {
  const cookie = await form(), start = at(0, "11:30"), month = monday.slice(0, 7);
  busy("private", {});
  assert.deepEqual((await times()).booked, [], "a private event is not a customer");
  await booking(cookie, { start });
  const got = await times();
  assert.deepEqual([got.booked, got.times.includes(start), got.times.includes(at(0, "12:00"))], [[start], false, false]);
  assert.equal((await times("website", month)).booked, undefined);
  const other = await form({ email: "b@example.com", phone: "9876500001" });
  assert.equal((await booking(other, { start })).error, "taken");
  await booking(cookie, { start: at(0, "15:00"), move: true });
  assert.deepEqual((await times()).booked, [at(0, "15:00")]);
  const r = (await Promise.all((await leadRows()).map((l) => readLead(l.id)))).find((l) => liveCall(l!))!, c = liveCall(r)!;
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "cancel", call: c.id, rev: c.rev, reason: "They asked", tell: false } }), 200);
  assert.deepEqual((await times()).booked, []);
});

test("two visitors want the same time at the same moment: one gets it", async () => {
  const [a, b] = [await form(), await form({ email: "b@example.com", phone: "9876500001" })], start = at(0, "11:30");
  const got = await Promise.all([booking(a, { start }), booking(b, { start })]);
  assert.deepEqual(got.map((g) => g.status).sort(), [200, 409]);
  assert.equal(google.live().length, 1);
});

test("a time that became busy in Google a moment ago is refused", async () => {
  const cookie = await form();
  assert.ok((await onDay(0)).includes(at(0, "12:00")));
  busy("meeting", {});
  assert.deepEqual([(await booking(cookie, { start: at(0, "12:00") })).error, await mine(cookie), google.events.size], ["taken", null, 1]);
});

test("Google down or cut off: nothing is booked, and nobody is told they are", async () => {
  const cookie = await form();
  google.mode = "down";
  assert.deepEqual([(await times()).status, (await booking(cookie, { start: at(0, "11:30") })).error, await mine(cookie)], [502, "down", null]);
  google.mode = "ok";
  assert.equal((await booking(cookie, { start: at(0, "11:30") })).status, 200);
  google.mode = "ended";
  assert.equal((await booking(cookie, { start: at(1, "11:30"), move: true })).error, "down");
  assert.deepEqual([(await mine(cookie)).start, !!(await googleLink())?.broken, (await times()).status], [at(0, "11:30"), true, 503]);
});

test("the visitor changes the time: the same event moves, and the old time is free again", async () => {
  const cookie = await form();
  await booking(cookie, { start: at(0, "11:30") });
  google.told.length = 0;
  const got = await booking(cookie, { start: at(1, "15:00"), move: true });
  assert.deepEqual([got.status, got.made, got.booked.start, got.booked.join, got.booked.emailed], [200, false, at(1, "15:00"), "https://meet.google.com/abc-defg-hij", true]);
  assert.deepEqual([google.events.size, google.live()[0].start.dateTime, google.told], [1, at(1, "15:00"), ["PATCH"]]);
  assert.ok((await onDay(0)).includes(at(0, "11:30")));
  const c = liveCall(await only())!;
  assert.deepEqual([c.was?.[0].start, c.calendly, c.invite], [at(0, "11:30"), undefined, true]);
  // A time that is taken leaves the call where it was.
  busy("meeting", {});
  assert.equal((await booking(cookie, { start: at(0, "12:00"), move: true })).error, "taken");
  assert.equal((await mine(cookie)).start, at(1, "15:00"));
});

test("moved and cancelled in the panel: Google tells the visitor", async () => {
  const cookie = await form();
  await booking(cookie, { start: at(0, "11:30") });
  let r = await only(), c = liveCall(r)!;
  google.told.length = 0;
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "edit", call: c.id, rev: c.rev, start: at(1, "11:30"), how: c.how, who: c.who, note: "PRIVATE note", tell: false } }), 200);
  assert.deepEqual([google.live()[0].start.dateTime, google.told, (await mine(cookie)).emailed], [at(1, "11:30"), ["PATCH"], true]);
  assert.ok(!JSON.stringify(google.live()).includes("PRIVATE"));
  r = await only();
  c = liveCall(r)!;
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "cancel", call: c.id, rev: c.rev, reason: "They asked", tell: false } }), 200);
  assert.deepEqual([google.live().length, google.told, await mine(cookie)], [0, ["PATCH", "DELETE"], null]);
  // They can book again, and get a new event.
  assert.equal((await booking(cookie, { start: at(2, "11:30") })).status, 200);
  assert.equal(google.live()[0].id, eventId(liveCall(await only())!.id));
});

test("a call the team adds by hand takes its time, and its guest isn't emailed by Google", async () => {
  await form();
  const r = await only();
  google.told.length = 0;
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "book", start: at(0, "11:30"), how: "meet", who: "Sushil", note: "", tell: false } }), 200);
  assert.deepEqual([google.live()[0].attendees, google.told], [undefined, []]);
  assert.ok(!(await onDay(0)).includes(at(0, "11:30")));
});

test("someone new who phones: added and booked in the panel, and visitors see the time as booked", async () => {
  const add = await panelRoute(new Request("http://localhost/api/team/panel", { method: "POST", body: JSON.stringify({ do: "add", type: "website", hospital: "Phone Dental", name: "Ravi", phone: "9876500009", email: "", website: "", industry: "health" }), headers: { "content-type": "application/json", cookie: `${TEAM_COOKIE}=${newSession()}; invictus_me=Sushil` } }));
  const { added } = await add.json(), start = at(0, "11:30");
  assert.equal(await panel({ do: "change", id: added, change: { do: "book", start, how: "phone", who: "Sushil", note: "", tell: false } }), 200);
  const got = await times();
  assert.deepEqual([google.live().length, google.told, got.booked, got.times.includes(start)], [1, [], [start], false]);
  assert.equal((await booking(await form(), { start })).error, "taken");
});

test("a teammate with an address is invited to the calls they take, and told of every change", async () => {
  assert.equal(await panel({ do: "team-email", name: "Sushil", email: "not an address" }), 400);
  assert.equal(await panel({ do: "team-email", name: "Sushil", email: "Owner@example.com" }), 400);
  assert.equal(await panel({ do: "team-email", name: "Nobody", email: "a@example.com" }), 400);
  assert.equal(await panel({ do: "team-email", name: "Sushil", email: " Mate@Example.com " }), 200);
  const guests = () => google.live().map((e) => (e.attendees ?? []).map((a: { email: string }) => a.email));
  const cookie = await form();
  await booking(cookie, { start: at(0, "11:30") });
  assert.deepEqual([guests(), google.told], [[["meena@example.com", "mate@example.com"]], ["POST"]]);
  await booking(cookie, { start: at(1, "11:30"), move: true });
  assert.deepEqual([guests(), google.told], [[["meena@example.com", "mate@example.com"]], ["POST", "PATCH"]]);
  let r = await only(), c = liveCall(r)!;
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "cancel", call: c.id, rev: c.rev, reason: "They asked", tell: false } }), 200);
  // Added by hand: only the teammate is invited. Given to somebody without an address, nobody is.
  google.told.length = 0;
  await panel({ do: "team-add", name: "Asha" });
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "book", start: at(0, "12:30"), how: "meet", who: "Sushil", note: "", tell: false } }), 200);
  assert.deepEqual([guests(), google.told], [[["mate@example.com"]], ["POST"]]);
  r = await only();
  c = liveCall(r)!;
  assert.equal(await panel({ do: "change", id: r.id, change: { do: "edit", call: c.id, rev: c.rev, start: c.start, how: c.how, who: "Asha", note: "", tell: false } }), 200);
  assert.deepEqual(guests(), [[]]);
  assert.equal(await panel({ do: "team-email", name: "Sushil", email: "" }), 200);
});

test("a website check books the same way, with its own words", async () => {
  const lead = await leadRoute(new Request("http://localhost/api/lead", { method: "POST", headers: { "x-forwarded-for": `10.8.0.${++ip}` }, body: JSON.stringify({ name: "Asha", hospital: "Shop", email: "asha@example.com", phone: "98765 43299", website: "shop.example", industry: "health", consent: true }) }));
  const cookie = lead.headers.get("set-cookie")!.split(";")[0];
  const res = await websiteBook(new Request("http://localhost/api/booking", { method: "POST", headers: { cookie, "x-forwarded-for": `10.9.0.${++ip}` }, body: JSON.stringify({ start: at(0, "14:00"), note: "PRIVATE question" }) }));
  await quiet();
  assert.deepEqual([(await res.json()).booked, google.live().length], [{ start: at(0, "14:00"), end: at(0, "14:30"), reschedule: "", meet: true }, 1]);
  const e = google.live()[0];
  assert.match(e.summary, /^Website report call/);
  assert.ok(!/PRIVATE|ad account/.test(JSON.stringify(e)));
  assert.ok((await (await calendarRoute(new Request("http://localhost/x", { headers: { cookie } }))).text()).includes("meet.google.com"));
});
