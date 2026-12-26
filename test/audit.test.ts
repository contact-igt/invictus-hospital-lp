import assert from "node:assert/strict";
import { test } from "node:test";
import { auditSite, normaliseSite, reviewCounts, toMessage, weekdayHours, whatsappProblem } from "../lib/audit";
import { assertPublicUrl, fetchSafe, isPrivateAddress } from "../lib/fetch-safe";
import { startSite } from "./site";

test("WhatsApp links", () => {
  assert.match(whatsappProblem("https://wa.me/9198176-33316")!, /extra characters/);
  assert.match(whatsappProblem("https://wa.me/8950062621")!, /country code/);
  assert.match(whatsappProblem("https://api.whatsapp.com/send?phone=98765 43210")!, /extra characters/);
  assert.match(whatsappProblem("https://wa.me/")!, /no phone number/);
  assert.equal(whatsappProblem("https://wa.me/919817633316"), null);
  assert.equal(whatsappProblem("https://wa.me/+919817633316"), null);
  assert.equal(whatsappProblem("https://wa.me/919817633316?text=Hello"), null);
  assert.equal(whatsappProblem("https://api.whatsapp.com/send?phone=%2B919817633316"), null);
  assert.equal(whatsappProblem("https://wa.me/message/ABC123"), null);
  assert.equal(whatsappProblem("https://example.com/"), null);
});

test("hours and review counts", () => {
  assert.deepEqual(weekdayHours("Mon–Sat: 9:30 AM – 7:00 PM"), ["9:30 AM to 7:00 PM"]);
  assert.deepEqual(weekdayHours("Monday to Saturday, 9:00 AM to 5:00 PM. Closed on Sundays"), ["9:00 AM to 5:00 PM"]);
  assert.deepEqual(weekdayHours("Mon–Sat: 9 AM – 5 PM | Sun: Emergency"), ["9:00 AM to 5:00 PM"]);
  assert.deepEqual(reviewCounts("2K+ Five-Star Google Reviews and 1,000+ Google Reviews"), [2000, 1000]);
  assert.deepEqual(reviewCounts("4.9 rating · 2000+ Reviews on Google"), [2000]);
});

test("private addresses are refused", async () => {
  delete process.env.AUDIT_ALLOW_PRIVATE;
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1"]) assert.equal(isPrivateAddress(ip), true, ip);
  assert.equal(isPrivateAddress("8.8.8.8"), false);
  for (const u of ["http://127.0.0.1/", "http://localhost/", "http://2130706433/", "http://[::1]/", "ftp://example.com/", "http://example.com:22/", "http://a:b@example.com/", "http://metadata.google.internal/"]) assert.throws(() => assertPublicUrl(new URL(u)), Error, u);
  const site = await startSite();
  await assert.rejects(fetchSafe(site.url));
  assert.equal(site.hits.length, 0);
  site.close();
});

test("finds the known mistakes on the sample site", async () => {
  process.env.AUDIT_ALLOW_PRIVATE = "1";
  const site = await startSite();
  const r = await auditSite(site.url);
  site.close();
  const f = (id: string) => r.findings.find((x) => x.id === id);
  assert.equal(r.pagesChecked, 4);
  assert.ok(!site.hits.includes("/secret/"), "robots.txt is respected");
  assert.equal(f("whatsapp-broken")?.pages.length, 3);
  assert.match(f("links-broken")!.detail, /\/gone\//);
  assert.match(f("links-dead")!.detail, /Read the leaflet/);
  assert.doesNotMatch(f("links-dead")!.detail, /Eye Care/);
  assert.match(f("links-mismatch")!.title, /Corneal Transplantation/);
  assert.equal(r.findings.filter((x) => x.id === "links-mismatch").length, 1);
  assert.match(f("phone-differs")!.detail, /9876543210 on 3 pages; 9000000001 on 1 page/);
  assert.match(f("hours-differ")!.detail, /9:30 AM to 7:00 PM.*9:00 AM to 5:00 PM/);
  assert.match(f("reviews-differ")!.detail, /1,000\+.*2,000\+/);
  assert.match(f("wording")!.detail, /best.*painless/);
  assert.equal(f("description")?.pages.length, 1);
  assert.equal(f("h1")?.pages.length, 1);
  assert.equal(f("viewport"), undefined);
  assert.match(toMessage(r), /We checked|we checked 4 pages/);
});

test("addresses typed without https", () => {
  assert.equal(normaliseSite(" example.com/page?x=1#y "), "https://example.com/page");
});
