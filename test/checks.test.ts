// Every new check is tried on a site with the problem and a site without it.
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { auditSite, type Stage } from "../lib/audit";
import { datesInText, olderThanMonths } from "../lib/dates";
import { INDUSTRIES, INDUSTRY_KEYS, toIndustry, type IndustryKey } from "../lib/industries";
import { hasReraNumber } from "../lib/industry-checks";
import { PACKAGES, priceFor } from "../lib/packages";
import { parseRobots } from "../lib/robots";
import { WALL } from "../lib/sites";

before(() => void (process.env.AUDIT_ALLOW_PRIVATE = "1"));
after(() => void delete process.env.AUDIT_ALLOW_PRIVATE);
const NOW = new Date("2026-12-26T06:00:00Z");

const filler = `<p>${"We look after people from across the city every single day. ".repeat(6)}</p>`;
type P = { title?: string; head?: string; viewport?: string | null; body?: string; footer?: string; menu?: string };
const page = (p: P = {}) => `<!doctype html><html><head><title>${p.title ?? "Home"}</title><meta name="description" content="x">
${p.viewport === null ? "" : `<meta name="viewport" content="${p.viewport ?? "width=device-width, initial-scale=1"}">`}${p.head ?? ""}</head>
<body><header><nav>${p.menu ?? ""}</nav></header><main><h1>${p.title ?? "Home"}</h1>${p.body ?? filler}</main><footer>${p.footer ?? '<a href="/privacy/">Privacy policy</a>'}</footer></body></html>`;

type Site = { pages: Record<string, P>; robots?: string; sitemap?: string | null; files?: Record<string, [type: string, body: string]> };
async function check(site: Site, industry: IndustryKey = "health", onStage?: (s: Stage) => void) {
  const pages: Record<string, P> = { "/privacy/": { title: "Privacy policy" }, ...site.pages };
  const server = http.createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    const base = `http://${req.headers.host}`;
    const send = (type: string, body: string, status = 200) => void res.writeHead(status, { "content-type": type }).end(body.replaceAll("BASE", base));
    if (path === "/robots.txt" && site.robots !== undefined) return send("text/plain", site.robots);
    if (path === "/sitemap.xml" && site.sitemap !== null) return send("application/xml", site.sitemap ?? "<urlset><url><loc>BASE/</loc></url></urlset>");
    if (site.files?.[path]) return send(...site.files[path]);
    return pages[path] ? send("text/html", page(pages[path])) : send("text/html", "Not found", 404);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const report = await auditSite(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, { industry, now: NOW, onStage });
    return { report, get: (id: string) => report.findings.find((f) => f.id === id) };
  } finally {
    server.close();
  }
}
const clean: Site = { pages: { "/": {} } };

test("a clean site has none of the new findings", async () => {
  const { report } = await check(clean);
  // The test server has no https, and this small site has no phone, WhatsApp or form.
  assert.deepEqual(report.findings.map((f) => f.id).sort(), ["call-missing", "form-missing", "https", "whatsapp-missing"]);
});

test("the parts of the check are reported in order", async () => {
  const stages: Stage[] = [];
  await check(clean, "health", (s) => stages.push(s));
  assert.deepEqual(stages, ["contact", "google", "seo", "wording", "blog", "mobile", "privacy"]);
});

test("robots.txt rules", () => {
  const r = parseRobots("User-agent: *\nDisallow: /*?sort=\nDisallow: /private\nAllow: /private/open\nDisallow: /*.php$\n\nUser-agent: Googlebot\nDisallow: /g\nSitemap: https://a.in/map.xml");
  assert.equal(r.allows("other", "/"), true, "a rule with a wildcard doesn't block everything");
  assert.equal(r.allows("other", "/list?sort=up"), false);
  assert.equal(r.allows("other", "/private/x"), false);
  assert.equal(r.allows("other", "/private/open/x"), true);
  assert.equal(r.allows("other", "/a.php"), false);
  assert.equal(r.allows("other", "/a.php5"), true);
  assert.equal(r.allows("googlebot", "/private"), true, "Googlebot follows only its own group");
  assert.equal(r.allows("googlebot", "/g/1"), false);
  assert.deepEqual(r.sitemaps, ["https://a.in/map.xml"]);
});

test("Google visibility: robots.txt", async () => {
  const all = await check({ ...clean, robots: "User-agent: *\nDisallow: /" });
  assert.equal(all.get("robots-home")?.level, "fix");
  const some = await check({ pages: { "/": { body: `${filler}<a href="/eyes/">Eyes</a>` }, "/eyes/": { title: "Eyes" } }, robots: "User-agent: Googlebot\nDisallow: /eyes/" });
  assert.equal(some.get("robots-home"), undefined);
  assert.equal(some.get("robots-blocked")?.level, "check");
  const none = await check({ ...clean, robots: "User-agent: *\nDisallow: /wp-admin/" });
  assert.equal(none.get("robots-home") ?? none.get("robots-blocked"), undefined);
});

test("Google visibility: noindex", async () => {
  const head = '<meta name="robots" content="noindex, follow">';
  assert.equal((await check({ pages: { "/": { head } } })).get("noindex-home")?.level, "fix");
  const inner = await check({ pages: { "/": { body: `${filler}<a href="/thanks/">Thanks</a>` }, "/thanks/": { title: "Thanks", head } } });
  assert.equal(inner.get("noindex")?.level, "check");
  assert.equal(inner.get("noindex-home"), undefined);
});

test("Google visibility: sitemap", async () => {
  assert.equal((await check({ ...clean, sitemap: null })).get("sitemap")?.level, "check");
  assert.equal((await check({ ...clean, sitemap: "<urlset></urlset>" })).get("sitemap-broken")?.level, "fix");
  const pointed = await check({ ...clean, sitemap: null, robots: "Sitemap: BASE/gone.xml" });
  assert.match(pointed.get("sitemap-broken")!.detail, /gone\.xml/);
  const named = await check({ ...clean, sitemap: null, robots: "Sitemap: BASE/map.xml", files: { "/map.xml": ["application/xml", "<urlset><url><loc>BASE/</loc></url></urlset>"] } });
  assert.equal(named.get("sitemap") ?? named.get("sitemap-broken"), undefined);
});

test("Google visibility: main pages with little text", async () => {
  const menu = '<a href="/eyes/">Eyes</a>';
  const thin = await check({ pages: { "/": { menu }, "/eyes/": { title: "Eyes", body: "<p>Coming soon</p>" } } });
  assert.deepEqual(thin.get("thin")?.pages.map((p) => new URL(p).pathname), ["/eyes/"]);
  assert.equal((await check({ pages: { "/": { menu }, "/eyes/": { title: "Eyes" } } })).get("thin"), undefined);
});

test("SEO: shared titles and picture descriptions", async () => {
  const body = `${filler}<a href="/a/">A</a><a href="/b/">B</a>`;
  const same = await check({ pages: { "/": { body }, "/a/": { title: "Care" }, "/b/": { title: "care" } } });
  assert.equal(same.get("title-same")?.pages.length, 2);
  assert.equal((await check({ pages: { "/": { body }, "/a/": { title: "Care" }, "/b/": { title: "Lab" } } })).get("title-same"), undefined);
  const files: Site["files"] = { "/a.png": ["image/png", "x"] };
  assert.ok((await check({ pages: { "/": { body: `${filler}<img src="/a.png">` } }, files })).get("alt"));
  assert.equal((await check({ pages: { "/": { body: `${filler}<img src="/a.png" alt="Ward"><img src="/a.png" alt="">` } }, files })).get("alt"), undefined);
});

test("pictures that don't load", async () => {
  const files: Site["files"] = { "/a.png": ["image/png", "x"] };
  const bad = await check({ pages: { "/": { body: `${filler}<img src="/a.png" alt="A"><img src="/gone.png" alt="B">` } }, files });
  assert.equal(bad.get("pictures-broken")?.level, "fix");
  assert.match(bad.get("pictures-broken")!.detail, /gone\.png/);
  assert.doesNotMatch(bad.get("pictures-broken")!.detail, /a\.png/);
  assert.equal((await check({ pages: { "/": { body: `${filler}<img src="/a.png" alt="A">` } }, files })).get("pictures-broken"), undefined);
});

test("blog dates", async () => {
  const home = { body: `${filler}<a href="/blog/">Blog</a>` };
  const blog = (body: string, head = "") => check({ pages: { "/": home, "/blog/": { title: "Blog", head, body: filler + body } } });
  assert.match((await blog("<p>14 March 2022</p><p>2 Jan 2021</p>")).get("blog-old")!.title, /March 2022/);
  assert.match((await blog('<time datetime="2025-01-10">x</time>')).get("blog-old")!.title, /January 2025/);
  assert.equal((await blog("<p>November 3, 2026</p>")).get("blog-old"), undefined);
  assert.ok((await blog("<p>03/04/2022</p>")).get("blog-undated"), "a date with two meanings isn't guessed");
  assert.ok((await blog("<p>Webinar on 14 March 2027</p>")).get("blog-undated"), "a future date isn't a post date");
  const feed = await check({
    pages: { "/": { ...home, head: '<link rel="alternate" type="application/rss+xml" href="/rss">' }, "/blog/": { title: "Blog" } },
    files: { "/rss": ["application/rss+xml", "<item><pubDate>Tue, 01 Dec 2026 09:00:00 +0000</pubDate></item>"] },
  });
  assert.equal(feed.get("blog-old") ?? feed.get("blog-undated"), undefined);
  const none = await check(clean);
  assert.ok(none.report.notes.some((n) => /didn’t find a blog/.test(n)));
  assert.equal(olderThanMonths(new Date("2026-06-25"), 6, NOW), true);
  assert.equal(olderThanMonths(new Date("2026-06-27"), 6, NOW), false);
  assert.equal(datesInText("31 February 2025").length, 0);
});

test("privacy policy link", async () => {
  const missing = await check({ pages: { "/": { footer: '<a href="/">Home</a>' } } });
  assert.equal(missing.get("privacy-missing")?.level, "fix");
  const noFooter = await check({ pages: { "/": { footer: "" } } });
  assert.equal(noFooter.get("privacy-missing")?.level, "check", "not certain when we couldn't read a footer");
  assert.equal((await check(clean)).get("privacy-missing"), undefined);
});

test("forms without consent", async () => {
  const form = (extra: string) => check({ pages: { "/": { body: `${filler}<div><form><input name="n"><input type="tel" name="p">${extra}</form></div>` } } });
  assert.equal((await form("")).get("form-consent")?.level, "check");
  assert.equal((await form("<label><input type=checkbox> I agree to be contacted</label>")).get("form-consent"), undefined);
  assert.equal((await form('<p>See our <a href="/privacy/">privacy policy</a></p>')).get("form-consent"), undefined);
  const search = await check({ pages: { "/": { body: `${filler}<form role="search"><input name="q"></form>` } } });
  assert.equal(search.get("form-consent"), undefined);
});

test("phone screen setting", async () => {
  assert.equal((await check({ pages: { "/": { viewport: null } } })).get("viewport")?.level, "fix");
  assert.equal((await check({ pages: { "/": { viewport: "width=1024" } } })).get("viewport-fixed")?.level, "fix");
  const fine = await check({ pages: { "/": { viewport: "width=device-width, minimum-scale=1" } } });
  assert.equal(fine.get("viewport") ?? fine.get("viewport-fixed"), undefined);
});

test("NMC wording runs only for hospitals", async () => {
  const site: Site = { pages: { "/": { body: `${filler}<p>Painless care from the best hospital</p>` } } };
  assert.ok((await check(site, "health")).get("wording"));
  for (const k of INDUSTRY_KEYS.filter((k) => k !== "health")) assert.equal((await check(site, k)).get("wording"), undefined, k);
});

test("estate", async () => {
  const home = { body: `${filler}<a href="/projects/palm-villas/">Palm Villas</a>` };
  const bad = await check({ pages: { "/": home, "/projects/palm-villas/": { title: "Palm Villas", body: `${filler}<p>RERA approved. Call 9876543210. Assured returns of 12%. From ₹85 lakh.</p>` } } }, "estate");
  for (const id of ["estate-rera", "estate-claims", "estate-price-date"]) assert.equal(bad.get(id)?.level, "check", id);
  assert.match(bad.get("estate-claims")!.detail, /Assured returns/);
  const good = await check({ pages: { "/": home, "/projects/palm-villas/": { title: "Palm Villas", body: `${filler}<p>RERA No: TN/29/Building/0123/2025. From ₹85 lakh. Prices as of 1 December 2026.</p>` } } }, "estate");
  for (const id of ["estate-rera", "estate-claims", "estate-price-date"]) assert.equal(good.get(id), undefined, id);
  for (const t of ["MahaRERA P52100012345", "PRM/KA/RERA/1251/446/PR/171014/000123", "UPRERAPRJ12345", "RERA Registration No. RAJ/P/2023/2345"]) assert.equal(hasReraNumber(t), true, t);
  for (const t of ["RERA approved", "RERA. Call +91 98765 43210", "RERA 9876543210", "RERA registered since 12/03/2024"]) assert.equal(hasReraNumber(t), false, t);
});

test("shop", async () => {
  const bad = await check({ pages: { "/": { footer: '<a href="/privacy/">Privacy</a><a href="/contact/">Contact</a>' }, "/contact/": { title: "Contact" } } }, "shop");
  assert.match(bad.get("shop-pages")!.title, /returns or delivery/);
  assert.equal(bad.get("shop-pages")!.level, "check");
  const footer = '<a href="/privacy/">Privacy</a><a href="/returns/">Returns</a><a href="/shipping/">Shipping</a><a href="/contact/">Contact</a>';
  const good = await check({ pages: { "/": { footer }, "/returns/": { title: "Returns" }, "/shipping/": { title: "Shipping" }, "/contact/": { title: "Contact" } } }, "shop");
  assert.equal(good.get("shop-pages"), undefined);
});

test("edu", async () => {
  const site = (text: string, extra = "") => check({ pages: { "/": { body: `${filler}<a href="/admissions/">Admissions</a>${extra}` }, "/admissions/": { title: "Admissions", body: `${filler}<p>${text}</p>` }, "/fees/": { title: "Fees" } } }, "edu");
  const bad = await site("Admissions open for 2025. 100% placement for all.");
  for (const id of ["edu-dates", "edu-fees", "edu-claims"]) assert.equal(bad.get(id)?.level, "check", id);
  const good = await site("Admissions open for 2027. Founded in 2025. Session 2025-26 results are out.", '<a href="/fees/">Fees</a>');
  for (const id of ["edu-dates", "edu-fees", "edu-claims"]) assert.equal(good.get(id), undefined, id);
});

test("fit", async () => {
  const bad = await check(clean, "fit");
  assert.match(bad.get("fit-basics")!.title, /timings, prices or a branch address/);
  assert.equal(bad.get("fit-basics")!.level, "check");
  const good = await check({ pages: { "/": { body: `${filler}<p>Open 6 AM to 10 PM. ₹1,500 a month. 12 Lake Road, Chennai 600017</p>` } } }, "fit");
  assert.equal(good.get("fit-basics"), undefined);
});

test("food", async () => {
  const bad = await check({ pages: { "/": { body: `${filler}<a href="/files/menu.pdf">Our menu</a>` } } }, "food");
  assert.match(bad.get("food-menu")!.title, /PDF/);
  assert.equal(bad.get("food-menu")!.level, "check");
  assert.equal(bad.get("food-hours")!.level, "check");
  const picture = await check({ pages: { "/": { body: `${filler}<a href="/menu/">Menu</a>` }, "/menu/": { title: "Menu", body: '<img src="/m.jpg" alt="Menu">' } }, files: { "/m.jpg": ["image/jpeg", "x"] } }, "food");
  assert.match(picture.get("food-menu")!.title, /picture/);
  const good = await check({ pages: { "/": { body: `${filler}<p>Open 11 am to 11 pm</p><a href="/files/menu.pdf">Menu PDF</a><a href="/menu/">Menu</a>` }, "/menu/": { title: "Menu", body: `${filler}<p>Dosa ₹90, Idli ₹60</p>` } } }, "food");
  assert.equal(good.get("food-menu") ?? good.get("food-hours"), undefined);
});

test("other", async () => {
  const bad = await check(clean, "other");
  assert.match(bad.get("other-basics")!.title, /a phone number, an address (and|or) opening hours/);
  assert.equal(bad.get("other-basics")!.level, "check");
  const good = await check({ pages: { "/": { body: `${filler}<p>Open 9 AM to 6 PM. 12 Lake Road, Chennai 600017</p><a href="tel:+919876543210">98765 43210</a>` } } }, "other");
  assert.equal(good.get("other-basics"), undefined);
  // Nobody else gets this check.
  assert.equal((await check(clean, "shop")).get("other-basics"), undefined);
});

test("page data", () => {
  assert.equal(toIndustry("estate"), "estate");
  for (const v of ["", "nope", undefined, null, ["shop"], "constructor"]) assert.equal(toIndustry(v), "health");
  assert.equal(WALL.length, 10);
  for (const k of INDUSTRY_KEYS) {
    assert.ok(INDUSTRIES[k].headline.accent);
    for (const p of PACKAGES) assert.equal(priceFor(p, k).amount, k === "health" || p.name === "Enterprise" ? p.price.amount : "Get a quote");
  }
});

test("many links to the wrong page become one finding, and the page limit holds", async () => {
  const names = ["Corneal Transplant", "Glaucoma Surgery", "Retina Laser"];
  const many = Array.from({ length: 30 }, (_, i) => [`/p${i}/`, { title: `Page ${i}` }] as const);
  const { report, get } = await check({ pages: { "/": { body: `${filler}<a href="/home-collection/">Home Collection</a>${names.map((n) => `<a href="/home-collection/">${n}</a>`).join("")}${many.map(([u]) => `<a href="${u}">x</a>`).join("")}` }, "/home-collection/": { title: "Home collection" }, ...Object.fromEntries(many) } });
  assert.match(get("links-mismatch")!.title, /^3 links/);
  assert.equal(report.findings.filter((f) => f.id === "links-mismatch").length, 1);
  assert.equal(report.pagesChecked, 33);
  const site = await import("./site").then((m) => m.startSite());
  assert.equal((await auditSite(site.url, { maxPages: 2 })).pagesChecked, 2);
  site.close();
});
