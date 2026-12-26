import * as cheerio from "cheerio";
import { datesInText, machineDate, newest, olderThanMonths } from "./dates";
import { fetchSafe, type Fetched } from "./fetch-safe";
import { INDUSTRIES, type IndustryKey } from "./industries";
import { industryFindings } from "./industry-checks";
import { parseRobots } from "./robots";

export type Area = "Contact" | "Links" | "Facts" | "Google visibility" | "SEO" | "Pictures" | "Speed" | "Wording" | "Details" | "Blog" | "Mobile" | "Privacy";
/** The parts of the check, in the order they run. */
export type Stage = "contact" | "google" | "seo" | "wording" | "blog" | "mobile" | "privacy";
export type Finding = {
  id: string;
  level: "fix" | "check"; // fix = certainly broken now, check = a person should look (shown as "Review")
  area: Area;
  title: string;
  detail: string;
  pages: string[];
};
export type Report = {
  site: string;
  checkedAt: string;
  pagesChecked: number;
  limited: boolean;
  findings: Finding[];
  passed: string[];
  notes: string[];
};

type Link = { href: string; raw: string; text: string; inNav: boolean; inHeader: boolean; inFooter: boolean };
export type Page = {
  url: string;
  title: string;
  description: string;
  h1: number;
  /** The viewport setting, or null when the page has none. */
  viewport: string | null;
  noindex: boolean;
  imagesNoAlt: number;
  text: string;
  links: Link[];
  hasForm: boolean;
  /** Forms that ask for personal details with no consent box or wording beside them. */
  formsNoConsent: number;
  images: string[];
  /** Text without the header, menu and footer. */
  mainText: string;
  jsonLd: string;
  /** Publishing dates found in the page's code. */
  published: Date[];
  feeds: string[];
  ms: number;
  bytes: number;
};

const MAX_PICTURES = 60;
const BLOG = /\/(?:blogs?|news|articles?|insights|stories|updates)(?:\/|$|-)/i;
const KEY_PAGES = /blog|news|article|privacy|contact|about|fee|price|pricing|admission|project|menu|timing|membership|return|refund|shipping|delivery/i;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function normaliseSite(input: string): string {
  const value = input.trim();
  const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  url.hash = "";
  url.search = "";
  return url.href;
}

function pageKey(href: string): string {
  const u = new URL(href);
  u.hash = "";
  u.search = "";
  return `${u.host.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "") || "/"}`.toLowerCase();
}

export function whatsappProblem(href: string): string | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  let number: string | null = null;
  if (host === "wa.me") {
    const path = decodeURIComponent(u.pathname).replace(/^\/|\/$/g, "");
    if (/^(message|c|p|qr|channel)\//.test(path)) return null;
    number = path.replace(/^\+/, ""); // WhatsApp accepts a plus sign here
  } else if ((host === "api.whatsapp.com" || host === "web.whatsapp.com") && u.pathname.startsWith("/send")) {
    number = (u.searchParams.get("phone") ?? "").trim().replace(/^\+/, "");
  } else return null;
  if (!number) return "has no phone number in it";
  if (/\D/.test(number)) return `has extra characters in the number (${number})`;
  if (/^[6-9]\d{9}$/.test(number)) return `is missing the 91 country code (${number})`;
  if (number.length < 8 || number.length > 15) return `has a number of the wrong length (${number})`;
  return null;
}

const digits = (s: string) => s.replace(/\D/g, "");
function phoneKey(href: string): string {
  const d = digits(decodeURIComponent(href.replace(/^tel:/i, "")));
  return d.length > 10 && d.startsWith("91") ? d.slice(2) : d.replace(/^0(?=\d{10}$)/, "");
}

export function weekdayHours(text: string): string[] {
  const found = new Set<string>();
  const re =
    /\bmon(?:day)?s?\b[^.|\n]{0,45}?(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\.?\s*(?:to|-|–|—)\s*(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m/gi;
  for (const m of text.matchAll(re)) {
    found.add(`${+m[1]}:${m[2] ?? "00"} ${m[3].toUpperCase()}M to ${+m[4]}:${m[5] ?? "00"} ${m[6].toUpperCase()}M`);
  }
  return [...found];
}

export function reviewCounts(text: string): number[] {
  const found = new Set<number>();
  const add = (n: string, k?: string) => {
    const value = Number(n.replace(/,/g, "")) * (k ? 1000 : 1);
    if (value >= 10) found.add(value);
  };
  for (const m of text.matchAll(/(\d[\d,.]*)\s*(k)?\s*\+?\s*(?:five[- ]star |5[- ]star )?google reviews/gi)) add(m[1], m[2]);
  for (const m of text.matchAll(/(\d[\d,.]*)\s*(k)?\s*\+?\s*reviews on google/gi)) add(m[1], m[2]);
  return [...found];
}

const PROMO: [string, RegExp][] = [
  ["best", /\bbest\s+(?:\w+\s+){0,3}(?:hospital|clinic|doctor|doctors|surgeon|dentist|centre|center)\b/i],
  ["No. 1", /(?:\bno\.?\s?1\b|#1\b)/i],
  ["painless", /\bpain(?:less|-free)\b/i],
  ["100%", /\b100\s?%/],
  ["guaranteed", /\bguarante(?:e|ed|es)\b/i],
];

const GENERIC = /\b(book|call|learn|read|more|view|see|explore|contact|home|whatsapp|click|here|get|all|check|next|appointment|consult\w*|logo|directions)\b/i;
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
const overlaps = (a: string[], b: string[]) => a.some((x) => b.some((y) => x.slice(0, 5) === y.slice(0, 5)));

function parse(res: Fetched): Page {
  const $ = cheerio.load(res.body);
  const links: Link[] = [];
  $("a").each((_, el) => {
    const a = $(el);
    const raw = (a.attr("href") ?? "").trim();
    let href = "";
    try {
      href = new URL(raw, res.url).href;
    } catch {}
    links.push({
      raw,
      href,
      text: clean(a.text() || a.attr("aria-label") || ""),
      inNav: a.closest("nav,[role=navigation],[role=menu]").length > 0 || !!a.attr("role") || !!a.attr("onclick") || !!a.attr("aria-haspopup"),
      inHeader: a.closest("header,nav,[role=navigation],[role=banner]").length > 0,
      inFooter: a.closest("footer,[role=contentinfo],[class*=footer i],[id*=footer i]").length > 0,
    });
  });
  const absolute = (v: string | undefined) => {
    try {
      return v && !/^data:/i.test(v.trim()) ? new URL(v.trim(), res.url).href : "";
    } catch {
      return "";
    }
  };
  const jsonLd = $('script[type="application/ld+json"]').map((_, el) => $(el).text()).get().join("\n");
  const published = [
    ...[...jsonLd.matchAll(/"datePublished"\s*:\s*"([^"]+)"/g)].map((m) => m[1]),
    ...$('meta[property="article:published_time"],meta[itemprop="datePublished"]').map((_, el) => $(el).attr("content") ?? "").get(),
    ...$("time[datetime]").map((_, el) => $(el).attr("datetime") ?? "").get(),
  ].map(machineDate).filter((d): d is Date => d !== null);
  const robots = $('meta[name="robots" i],meta[name="googlebot" i]').map((_, el) => $(el).attr("content") ?? "").get().join(",");
  const page: Page = {
    url: res.url,
    title: clean($("title").first().text()),
    description: clean($('meta[name="description"]').attr("content") ?? ""),
    h1: $("h1").length,
    viewport: $('meta[name="viewport" i]').first().attr("content") ?? null,
    noindex: /\b(?:noindex|none)\b/i.test(robots),
    imagesNoAlt: $("img:not([alt])").length,
    hasForm: $("form").filter((_, f) => $(f).find('input[type=tel],input[type=email],input[type=text],input:not([type]),textarea').length > 1).length > 0,
    formsNoConsent: $("form").filter((_, f) => asksWithoutConsent($, $(f))).length,
    images: [...new Set($("img").map((_, el) => absolute($(el).attr("data-src") ?? $(el).attr("data-lazy-src") ?? $(el).attr("src"))).get().filter(Boolean))],
    jsonLd,
    published,
    feeds: $('link[rel="alternate"][type="application/rss+xml"]').map((_, el) => absolute($(el).attr("href"))).get().filter((h) => h && !/comments/i.test(h)),
    links,
    mainText: "",
    text: "",
    ms: res.ms,
    bytes: res.bytes,
  };
  $("script,style,noscript,template").remove();
  $("br,p,div,li,td,tr,h1,h2,h3,h4,h5,section").each((_, el) => void $(el).append(" "));
  page.text = clean($("body").text());
  $("header,nav,footer,[role=navigation],[role=contentinfo]").remove();
  page.mainText = clean($("body").text());
  return page;
}

function asksWithoutConsent($: cheerio.CheerioAPI, form: ReturnType<cheerio.CheerioAPI>): boolean {
  if (form.find("input[type=password],input[type=search]").length || form.is("[role=search]")) return false;
  const personal = form.find("input,textarea").filter((_, el) => {
    const f = $(el);
    return /^(?:tel|email)$/i.test(f.attr("type") ?? "") || (!/^(?:hidden|submit|button|checkbox|radio)$/i.test(f.attr("type") ?? "") && /phone|mobile|e-?mail|whatsapp|full.?name|your.?name/i.test(`${f.attr("name") ?? ""} ${f.attr("placeholder") ?? ""}`));
  });
  if (!personal.length) return false;
  // The consent line sometimes sits just outside the form, so read a little around it too.
  const inside = clean(form.text());
  const around = clean(form.parent().text());
  const text = around.length < inside.length + 400 ? around : inside;
  return !/consent|privacy|i agree|you agree|by (?:submitting|clicking|continuing)|may contact (?:me|you)|authori[sz]e/i.test(text);
}

export async function auditSite(
  input: string,
  opts: { maxPages?: number; deadlineMs?: number; industry?: IndustryKey; now?: Date; onPage?: (n: number, max: number) => void; onStage?: (s: Stage) => void } = {},
): Promise<Report> {
  const maxPages = opts.maxPages ?? 40;
  const industry = opts.industry ?? "health";
  const now = opts.now ?? new Date();
  const { who } = INDUSTRIES[industry];
  const deadline = opts.deadlineMs ?? 40_000;
  const signal = AbortSignal.timeout(deadline);
  const crawl = AbortSignal.timeout(deadline * 0.75); // leaves time for pictures, links and the blog
  const start = normaliseSite(input);
  const first = await fetchSafe(start, signal);
  if (first.status >= 400) throw new Error(`The website answered with an error (${first.status})`);
  if (!/html/.test(first.type)) throw new Error("That address isn't a web page");

  const home = first.url;
  const speedCheck = pageSpeed(home); // runs alongside the page checks
  const host = new URL(home).host.replace(/^www\./, "");
  const sameSite = (href: string) => {
    try {
      const u = new URL(href);
      return /^https?:$/.test(u.protocol) && u.host.replace(/^www\./, "") === host;
    } catch {
      return false;
    }
  };
  const open = async (path: string) => {
    try {
      return await fetchSafe(new URL(path, home).href, signal);
    } catch {
      return null;
    }
  };

  const robotsFile = await open("/robots.txt");
  const robots = parseRobots(robotsFile?.status === 200 && !/html/.test(robotsFile.type) ? robotsFile.body : "");
  const pathOf = (href: string) => {
    const u = new URL(href);
    return u.pathname + u.search;
  };
  const notAPage = (href: string) => {
    const path = new URL(href).pathname;
    return /\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3|xml|ico)$/i.test(path) || /\/(wp-admin|wp-login|cart|feed)\b|\/(checkout|account|login|search)(\/|$)/.test(path);
  };
  const blocked = new Set<string>(); // pages Google is told not to read
  const skip = (href: string) => {
    if (notAPage(href)) return true;
    if (!robots.allows("googlebot", pathOf(href))) blocked.add(href);
    return !robots.allows("invictuswebsiteaudit", pathOf(href));
  };

  const pages: Page[] = [];
  const broken = new Map<string, { status: number; from: string }>();
  let unread = 0;
  const seen = new Set<string>([pageKey(start), pageKey(home)]);
  const queue: { url: string; from: string }[] = [];
  const enqueue = (href: string, from: string) => {
    if (!sameSite(href) || skip(href)) return;
    const key = pageKey(href);
    if (seen.has(key)) return;
    seen.add(key);
    // Pages the checks need most are read first, in case the site has more than we can cover.
    if (from === home && /^\/[^/]*\/?$/.test(new URL(href).pathname) && KEY_PAGES.test(new URL(href).pathname)) queue.unshift({ url: href, from });
    else queue.push({ url: href, from });
  };
  const take = (res: Fetched) => {
    const page = parse(res);
    pages.push(page);
    opts.onPage?.(pages.length, maxPages);
    for (const l of page.links) if (l.href) enqueue(l.href, page.url);
  };
  take(first);

  const locs = (xml: string) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
  // Read every sitemap named in robots.txt, or the usual addresses when none is named.
  const named = robots.sitemaps.map((u) => URL.canParse(u, home) ? new URL(u, home).href : "").filter(Boolean).slice(0, 5);
  let sitemap: string[] = [];
  let sitemapState: "ok" | "missing" | "unread" = "missing";
  const badSitemaps: { url: string; why: string }[] = [];
  for (const url of named.length ? [...named, "/sitemap.xml"] : ["/sitemap.xml", "/sitemap_index.xml"]) {
    if (sitemapState === "ok" && !named.includes(url)) break;
    const res = await open(url);
    const isNamed = named.includes(url);
    if (!res || (res.status >= 400 && res.status !== 404 && res.status !== 410)) {
      if (sitemapState !== "ok") sitemapState = "unread";
      continue;
    }
    const found = locs(res.body);
    if (found.length || (res.status === 200 && !/html|xml|text/.test(res.type))) sitemapState = "ok"; // a compressed sitemap can't be read here
    else if (res.status !== 200) {
      if (isNamed) badSitemaps.push({ url, why: `robots.txt points to ${short(new URL(url, home).href)}, which doesn’t exist.` });
    } else if (/xml/.test(res.type) || /^\s*<(?:\?xml|urlset|sitemapindex)/i.test(res.body)) badSitemaps.push({ url, why: `${short(res.url)} opens, but lists no pages.` });
    else if (isNamed) badSitemaps.push({ url, why: `robots.txt points to ${short(res.url)}, which isn’t a sitemap.` });
    sitemap = sitemap.concat(found);
  }
  for (const child of sitemap.filter((u) => /\.xml(\?|$)/.test(u) && sameSite(u)).slice(0, 5)) sitemap = sitemap.concat(locs((await open(child))?.body ?? ""));
  for (const u of sitemap) if (!/\.xml(\?|$)/.test(u)) enqueue(u, "the sitemap");

  let busy = 0; // counted too, so we never go past maxPages
  const worker = async () => {
    while (queue.length && pages.length + unread + broken.size + busy < maxPages && !crawl.aborted) {
      const next = queue.shift()!;
      busy++;
      try {
        const res = await fetchSafe(next.url, crawl);
        if (res.status === 404 || res.status === 410 || res.status >= 500) broken.set(next.url, { status: res.status, from: next.from });
        else if (res.status >= 400) unread++;
        else if (/html/.test(res.type) && sameSite(res.url)) take(res);
      } catch {
        unread++;
      }
      busy--;
    }
  };
  // Workers can find the queue empty while another is still adding to it, so go round again.
  while (queue.length && pages.length + unread + broken.size + busy < maxPages && !crawl.aborted) {
    await Promise.all(Array.from({ length: 3 }, worker));
  }

  const report: Report = {
    site: home,
    checkedAt: new Date().toISOString(),
    pagesChecked: pages.length,
    limited: false,
    findings: [],
    passed: [],
    notes: [],
  };
  const add = (f: Finding) => report.findings.push({ ...f, pages: [...new Set(f.pages)] });
  const every = pages.flatMap((p) => p.links.map((l) => ({ ...l, page: p.url })));

  if (pages[0].text.length < 250) {
    report.limited = true;
    report.notes.push("The homepage is drawn by script after it loads, so the automatic check could read only part of it. A person should review this site.");
  }
  if (unread) report.notes.push(`${plural(unread, "page")} couldn't be read, so ${unread === 1 ? "it isn't" : "they aren't"} in this report.`);
  if (queue.length) report.notes.push(`The site has more pages. This check covered ${plural(pages.length, "page")}.`);

  // Contact
  opts.onStage?.("contact");
  const wa = every.filter((l) => /(^|\.)(wa\.me|whatsapp\.com)$/.test(safeHost(l.href)) || /^whatsapp:/.test(l.href));
  const badWa = new Map<string, { why: string; pages: string[] }>();
  for (const l of wa) {
    const why = whatsappProblem(l.href);
    if (!why) continue;
    const e = badWa.get(l.href) ?? { why, pages: [] };
    e.pages.push(l.page);
    badWa.set(l.href, e);
  }
  for (const [href, e] of badWa) {
    add({ id: "whatsapp-broken", level: "fix", area: "Contact", title: "A WhatsApp button won't open a chat", detail: `The link ${e.why}. Link used: ${href}`, pages: e.pages });
  }
  if (!wa.length && !report.limited) {
    add({ id: "whatsapp-missing", level: "check", area: "Contact", title: "We found no WhatsApp button", detail: `${who[0].toUpperCase()}${who.slice(1)} who prefer to message have no quick way to reach you.`, pages: [home] });
  } else if (wa.length && !badWa.size) report.passed.push("WhatsApp links are written correctly");

  const tels = every.filter((l) => /^tel:/i.test(l.raw));
  const badTel = tels.filter((l) => {
    const n = phoneKey(l.raw).length;
    return n < 3 || (n > 5 && n < 8) || n > 13;
  });
  for (const raw of new Set(badTel.map((l) => l.raw))) {
    add({ id: "call-broken", level: "fix", area: "Contact", title: "A call button has an unusable number", detail: `Link used: ${raw}`, pages: badTel.filter((l) => l.raw === raw).map((l) => l.page) });
  }
  if (!tels.length && !report.limited) {
    add({ id: "call-missing", level: "fix", area: "Contact", title: "Phone numbers can't be tapped to call", detail: `We found no call links, so ${who} on a phone must copy the number by hand.`, pages: [home] });
  } else if (tels.length && !badTel.length) report.passed.push("Call buttons have usable numbers");

  if (!pages.some((p) => p.hasForm) && !report.limited) {
    add({ id: "form-missing", level: "check", area: "Contact", title: "We found no enquiry or booking form", detail: "It may load from another service. Test it by hand.", pages: [home] });
  }

  // Links
  if (broken.size) {
    add({
      id: "links-broken", level: "fix", area: "Links", title: `${plural(broken.size, "link")} ${broken.size === 1 ? "leads" : "lead"} to a missing page`,
      detail: [...broken].slice(0, 5).map(([u, b]) => `${short(u)} (linked from ${b.from.startsWith("http") ? short(b.from) : b.from})`).join("; "),
      pages: [...broken.values()].map((b) => b.from).filter((u) => u.startsWith("http")),
    });
  } else report.passed.push("No missing pages among the links we followed");

  const dead = every.filter((l) => !l.inNav && l.text.length > 2 && l.text.length < 80 && (l.raw === "#" || l.raw === "" || /^javascript:/i.test(l.raw)));
  if (dead.length) {
    const labels = [...new Set(dead.map((l) => l.text))];
    add({ id: "links-dead", level: "check", area: "Links", title: `${plural(labels.length, "link")} may go nowhere`, detail: `Labels: ${labels.slice(0, 6).join(", ")}`, pages: dead.map((l) => l.page) });
  }

  const mismatched: { label: string; opens: string; from: string[] }[] = [];
  const byTarget = new Map<string, Map<string, string[]>>();
  for (const l of every) {
    if (!l.href || !sameSite(l.href) || !l.text || l.text.split(" ").length > 5 || new URL(l.href).hash) continue;
    const m = byTarget.get(pageKey(l.href)) ?? new Map<string, string[]>();
    m.set(l.text, [...(m.get(l.text) ?? []), l.page]);
    byTarget.set(pageKey(l.href), m);
  }
  for (const [target, labels] of byTarget) {
    const path = words(target.slice(target.indexOf("/")));
    if (!path.length || ![...labels.keys()].some((t) => overlaps(words(t), path))) continue;
    const targetPage = pages.find((p) => pageKey(p.url) === target);
    for (const [label, from] of labels) {
      const w = words(label);
      if (w.length < 2 || GENERIC.test(label) || overlaps(w, path)) continue;
      if (targetPage && overlaps(w, words(targetPage.title))) continue;
      mismatched.push({ label, opens: target.slice(target.indexOf("/")), from });
    }
  }
  if (mismatched.length) {
    const [one] = mismatched;
    const single = mismatched.length === 1;
    add({
      id: "links-mismatch", level: "check", area: "Links", title: single ? `“${one.label}” may lead to the wrong page` : `${mismatched.length} links may lead to the wrong page`,
      detail: single ? `It opens ${one.opens}` : `${mismatched.slice(0, 5).map((m) => `“${m.label}” opens ${m.opens}`).join("; ")}${mismatched.length > 5 ? `; and ${mismatched.length - 5} more` : ""}`,
      pages: mismatched.flatMap((m) => m.from),
    });
  }

  const reviewLinks = [...new Set(every.filter((l) => /^(g\.page|search\.google\.com)$/.test(safeHost(l.href))).map((l) => l.href))].slice(0, 3);
  for (const href of reviewLinks) {
    try {
      const r = await fetchSafe(href, signal);
      const u = new URL(r.url);
      if (r.status === 404 || (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname === "/" && !u.search)) {
        add({ id: "review-link", level: "fix", area: "Links", title: "The Google review link doesn't open your reviews", detail: `Link used: ${href}`, pages: every.filter((l) => l.href === href).map((l) => l.page) });
      }
    } catch {}
  }

  // Facts
  const mainPhone = new Map<string, string[]>();
  for (const p of pages) {
    const t = p.links.find((l) => /^tel:/i.test(l.raw));
    if (t) mainPhone.set(phoneKey(t.raw), [...(mainPhone.get(phoneKey(t.raw)) ?? []), p.url]);
  }
  if (mainPhone.size > 1) {
    const sorted = [...mainPhone].sort((a, b) => b[1].length - a[1].length);
    add({
      id: "phone-differs", level: "check", area: "Facts", title: "The main phone number isn't the same on every page",
      detail: sorted.slice(0, 4).map(([n, on]) => `${n} on ${plural(on.length, "page")}`).join("; "), pages: sorted.slice(1).flatMap(([, on]) => on),
    });
  } else if (mainPhone.size === 1) report.passed.push("The main phone number is the same on every page");

  const compare = <T,>(id: string, title: string, read: (p: Page) => T[], show: (v: T) => string, pass: string) => {
    const at = new Map<T, string[]>();
    for (const p of pages) for (const v of read(p)) at.set(v, [...(at.get(v) ?? []), p.url]);
    if (at.size > 1) {
      const sorted = [...at].sort((a, b) => b[1].length - a[1].length);
      add({ id, level: "check", area: "Facts", title, detail: sorted.slice(0, 4).map(([v, on]) => `${show(v)} (${short(on[0])}${on.length > 1 ? ` and ${on.length - 1} more` : ""})`).join("; "), pages: sorted.slice(1).flatMap(([, on]) => on) });
    } else if (at.size === 1) report.passed.push(pass);
  };
  compare("hours-differ", "Opening hours differ between pages", (p) => weekdayHours(p.text), String, "Opening hours match across pages");
  compare("reviews-differ", "The Google review count differs between places", (p) => reviewCounts(p.text), (n) => `${n.toLocaleString("en-IN")}+`, "The Google review count matches across pages");

  const basics = (id: string, area: Area, level: Finding["level"], title: (n: number) => string, detail: string, test: (p: Page) => boolean, pass: string) => {
    const hit = pages.filter(test);
    if (hit.length) add({ id, level, area, title: title(hit.length), detail, pages: hit.map((p) => p.url) });
    else if (pass) report.passed.push(pass);
  };

  // Google visibility
  opts.onStage?.("google");
  const homeBlocked = !robots.allows("googlebot", pathOf(home));
  if (homeBlocked) {
    add({ id: "robots-home", level: "fix", area: "Google visibility", title: "Google is told not to read your homepage", detail: "A rule in robots.txt blocks it.", pages: [home] });
  }
  const blockedPages = [...blocked].filter((u) => pageKey(u) !== pageKey(home));
  if (blockedPages.length) {
    add({ id: "robots-blocked", level: "check", area: "Google visibility", title: `${plural(blockedPages.length, "page")} ${blockedPages.length === 1 ? "is" : "are"} blocked from Google by robots.txt`, detail: "Fine for private pages, a problem for pages you want people to find.", pages: blockedPages });
  }
  if (!homeBlocked && !blockedPages.length) report.passed.push("robots.txt doesn’t block the pages we found");
  if (pages[0].noindex) add({ id: "noindex-home", level: "fix", area: "Google visibility", title: "Your homepage is hidden from Google", detail: "It is marked “noindex”, which tells Google to leave it out of search results.", pages: [home] });
  const inner = pages.slice(1);
  const hidden = inner.filter((p) => p.noindex);
  if (hidden.length) add({ id: "noindex", level: "check", area: "Google visibility", title: `${plural(hidden.length, "page")} ${hidden.length === 1 ? "is" : "are"} hidden from Google`, detail: "Marked “noindex”. Fine for thank-you pages, a problem for your main pages.", pages: hidden.map((p) => p.url) });
  else if (!pages[0].noindex) report.passed.push("No page we read is hidden from Google");

  const broke = badSitemaps.length > 0;
  if (broke) add({ id: "sitemap-broken", level: "fix", area: "Google visibility", title: "Your sitemap is broken", detail: badSitemaps.map((b) => b.why).join(" "), pages: [home] });
  else if (sitemapState === "missing") add({ id: "sitemap", level: "check", area: "Google visibility", title: "We found no sitemap", detail: "A sitemap helps Google find every page.", pages: [home] });
  else if (sitemapState === "ok") report.passed.push("Google can read your sitemap");
  else report.notes.push("The sitemap couldn’t be read, so it isn’t in this report.");

  const menu = new Set(pages[0].links.filter((l) => l.inHeader && l.href && sameSite(l.href)).map((l) => pageKey(l.href)));
  const thin = pages.filter((p) => (p === pages[0] || menu.has(pageKey(p.url))) && !p.noindex && !/contact|gallery|photos|videos|login|book|appointment|thank/i.test(new URL(p.url).pathname) && p.mainText.length < 200);
  if (thin.length) {
    add({ id: "thin", level: "check", area: "Google visibility", title: `${plural(thin.length, "main page")} ${thin.length === 1 ? "has" : "have"} very little text`, detail: "We read fewer than 200 letters outside the menu and footer. The text may be in pictures or added by script, which Google can miss.", pages: thin.map((p) => p.url) });
  } else report.passed.push("Main pages have text Google can read");

  // SEO, pictures and speed
  opts.onStage?.("seo");
  basics("title", "SEO", "fix", (n) => `${plural(n, "page")} ${n === 1 ? "has" : "have"} no title for Google`, `The title is the blue line ${who} see in search results.`, (p) => !p.title, "Every page has a title for Google");
  const titles = new Map<string, Page[]>();
  for (const p of pages) if (p.title && !p.noindex && !/\/page\/\d+/.test(p.url)) titles.set(p.title.toLowerCase(), [...(titles.get(p.title.toLowerCase()) ?? []), p]);
  const shared = [...titles.values()].filter((t) => new Set(t.map((p) => pageKey(p.url))).size > 1);
  if (shared.length) {
    const on = shared.flat();
    add({ id: "title-same", level: "check", area: "SEO", title: `${plural(on.length, "page")} share a title with another page`, detail: shared.slice(0, 3).map((t) => `“${t[0].title}” on ${plural(t.length, "page")}`).join("; "), pages: on.map((p) => p.url) });
  } else if (pages.length > 1) report.passed.push("Each page has its own title");
  basics("description", "SEO", "check", (n) => `${plural(n, "page")} ${n === 1 ? "has" : "have"} no Google description`, "Google will pick its own text to show under the title.", (p) => !p.description, "Every page has a Google description");
  basics("h1", "SEO", "check", (n) => `${plural(n, "page")} ${n === 1 ? "has" : "have"} no main heading`, `A clear main heading tells ${who} and Google what the page is about.`, (p) => p.h1 === 0, "Every page has a main heading");
  const noAlt = pages.reduce((n, p) => n + p.imagesNoAlt, 0);
  if (noAlt) add({ id: "alt", level: "check", area: "SEO", title: `${plural(noAlt, "picture")} ${noAlt === 1 ? "has" : "have"} no description`, detail: "Counted once for each page it appears on. Screen readers and Google rely on these.", pages: pages.filter((p) => p.imagesNoAlt).map((p) => p.url) });
  else if (pages.some((p) => p.images.length)) report.passed.push("Pictures have descriptions");

  const pictures = [...new Set(pages.flatMap((p) => p.images))].filter((u) => /^https?:/.test(u) && (!sameSite(u) || robots.allows("invictuswebsiteaudit", pathOf(u))));
  const toTry = pictures.slice(0, MAX_PICTURES);
  const lost: string[] = [];
  let tried = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let u = toTry.shift(); u && !signal.aborted; u = toTry.shift()) {
      const res = await open(u);
      if (res) tried++;
      if (res?.status === 404 || res?.status === 410) lost.push(u); // anything else may only be blocking us
    }
  }));
  if (lost.length) {
    add({ id: "pictures-broken", level: "fix", area: "Pictures", title: `${plural(lost.length, "picture")} ${lost.length === 1 ? "doesn’t" : "don’t"} load`, detail: `Missing: ${lost.slice(0, 4).map(short).join(", ")}${lost.length > 4 ? ` and ${lost.length - 4} more` : ""}`, pages: pages.filter((p) => p.images.some((u) => lost.includes(u))).map((p) => p.url) });
  } else if (tried) report.passed.push(`${tried === 1 ? "The picture" : `All ${tried} pictures`} we tried ${tried === 1 ? "loads" : "load"}`);
  if (tried < pictures.length) report.notes.push(`We tried ${tried} of ${pictures.length} pictures.`);
  if (first.ms > 2500) add({ id: "slow", level: "check", area: "Speed", title: "The homepage was slow to answer", detail: `It took ${(first.ms / 1000).toFixed(1)} seconds from our server.`, pages: [home] });
  else report.passed.push("The homepage answered quickly");
  const speed = await speedCheck;
  if (speed !== null) {
    if (speed < 50) add({ id: "mobile-speed", level: "fix", area: "Speed", title: `Google scores mobile speed at ${speed} out of 100`, detail: "Below 50 is in Google's poor range.", pages: [home] });
    else if (speed < 90) add({ id: "mobile-speed", level: "check", area: "Speed", title: `Google scores mobile speed at ${speed} out of 100`, detail: "90 or more is in Google's good range.", pages: [home] });
    else report.passed.push(`Google scores mobile speed at ${speed} out of 100`);
  }

  // Wording for hospitals, or the chosen industry's own checks
  opts.onStage?.("wording");
  if (industry === "health") {
    const promo = PROMO.map(([label, re]) => ({ label, on: pages.filter((p) => re.test(p.text)).map((p) => p.url) })).filter((x) => x.on.length);
    if (promo.length) add({ id: "wording", level: "check", area: "Wording", title: "Some wording should be reviewed against the NMC advertising rules", detail: promo.map((x) => `“${x.label}” on ${plural(x.on.length, "page")}`).join("; "), pages: promo.flatMap((x) => x.on) });
  } else industryFindings(industry, pages, { home, now, limited: report.limited }).forEach(add);

  // Blog
  opts.onStage?.("blog");
  const posts = pages.filter((p) => BLOG.test(new URL(p.url).pathname));
  const feed = [...posts, pages[0]].flatMap((p) => p.feeds).find((u) => sameSite(u) && robots.allows("invictuswebsiteaudit", pathOf(u)));
  const feedDates = feed ? [...((await open(feed))?.body ?? "").matchAll(/<pubDate>\s*(?:<!\[CDATA\[)?([^<\]]+)/gi)].map((m) => machineDate(m[1])) : [];
  if (posts.length || feedDates.length) {
    const coded = newest([...feedDates, ...posts.flatMap((p) => p.published)], now);
    const latest = coded ?? newest(posts.flatMap((p) => datesInText(p.mainText)), now);
    const at = posts.length ? [posts[0].url] : [home];
    if (!latest) add({ id: "blog-undated", level: "check", area: "Blog", title: "We couldn’t read a date on your blog", detail: "Open it and check that the newest post is recent.", pages: at });
    else {
      const when = latest.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
      if (olderThanMonths(latest, 6, now)) add({ id: "blog-old", level: "check", area: "Blog", title: `Newest blog post is from ${when}`, detail: "This is the newest date we found on the blog pages we read. Old dates can make you look closed.", pages: at });
      else report.passed.push(`The newest blog date we found is ${when}`);
    }
  } else report.notes.push("We didn’t find a blog on the pages we read.");

  // Mobile
  opts.onStage?.("mobile");
  basics("viewport", "Mobile", "fix", (n) => `${plural(n, "page")} ${n === 1 ? "isn’t" : "aren’t"} set up for phones`, "The phone screen setting is missing, so text and buttons will look tiny.", (p) => p.viewport === null, "");
  basics("viewport-fixed", "Mobile", "fix", (n) => `${plural(n, "page")} ${n === 1 ? "uses" : "use"} a fixed width on phones`, "The page is set to one width in pixels, so it doesn’t adjust to the phone.", (p) => /\bwidth\s*=\s*\d/i.test((p.viewport ?? "").replace(/(?:min|max)imum-\S+/gi, "")), "");
  if (!report.findings.some((f) => f.area === "Mobile")) report.passed.push("Pages are set up for phone screens");

  // Privacy
  opts.onStage?.("privacy");
  if (!home.startsWith("https:")) add({ id: "https", level: "fix", area: "Privacy", title: "The website isn’t secure", detail: "Browsers warn visitors with “Not secure” before they fill in a form.", pages: [home] });
  else report.passed.push("The website uses a secure connection");
  const hasPolicy = every.some((l) => /privacy|data protection/i.test(`${l.text} ${l.raw}`)) || pages.some((p) => /privacy/i.test(new URL(p.url).pathname));
  if (hasPolicy) report.passed.push("There is a privacy policy link");
  else if (!report.limited) {
    // Certain only when we read the whole site, including a footer with links in it.
    const sure = !unread && !queue.length && every.some((l) => l.inFooter);
    add({ id: "privacy-missing", level: sure ? "fix" : "check", area: "Privacy", title: "We didn’t find a privacy policy link", detail: "We looked at every link on the pages we read. Visitors expect one in the footer and beside each form.", pages: [home] });
  }
  basics("form-consent", "Privacy", "check", (n) => `Forms on ${plural(n, "page")} ask for details without consent wording`, "We didn’t find a consent box or a line saying how the details will be used.", (p) => p.formsNoConsent > 0, pages.some((p) => p.hasForm) ? "Forms mention consent or privacy" : "");

  report.findings.sort((a, b) => (a.level === b.level ? 0 : a.level === "fix" ? -1 : 1));
  return report;
}

async function pageSpeed(url: string): Promise<number | null> {
  const key = process.env.PAGESPEED_API_KEY;
  if (!key) return null;
  try {
    const q = new URLSearchParams({ url, key, strategy: "mobile", category: "performance" });
    const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(30_000) });
    const score = (await res.json())?.lighthouseResult?.categories?.performance?.score;
    return typeof score === "number" ? Math.round(score * 100) : null;
  } catch {
    return null;
  }
}

function safeHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function short(href: string): string {
  try {
    const u = new URL(href);
    return u.pathname === "/" ? "homepage" : decodeURIComponent(u.pathname);
  } catch {
    return href;
  }
}

/** Text the team can paste into WhatsApp after reading the report. */
export function toMessage(r: Report): string {
  const top = r.findings.slice(0, 3).map((f, i) => `${i + 1}. ${f.title}`);
  if (!top.length) return `Hello, we checked ${plural(r.pagesChecked, "page")} on ${new URL(r.site).host} and the automatic check found no problems. Would you like a person to review the content and design too?`;
  return `Hello, we checked ${plural(r.pagesChecked, "page")} on ${new URL(r.site).host} and found:\n${top.join("\n")}\n\nCan I show you these on a 30-minute call?`;
}
