// One small set of checks per industry. Always "Review": a person should look before anyone acts on them.
import type { Finding, Page } from "./audit";
import type { IndustryKey } from "./industries";

type Found = Omit<Finding, "level" | "area">;
type Context = { home: string; now: Date; limited: boolean };

const PRICE = /(?:₹|\bRs\.?|\bINR)\s*\d/i;
const TIME = /\b\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?m\b|\b\d{1,2}:\d{2}\s*(?:to|-|–|—)\s*\d{1,2}:\d{2}\b|\b24\s*(?:hours|hrs|[x/×]\s*7)\b/i;
const label = (p: Page) => `${decode(new URL(p.url).pathname)} ${p.title}`;
const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
const urls = (pages: Page[]) => pages.map((p) => p.url);
const list = (items: string[], or = "or") => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${or} ${items.at(-1)}`);

/** Phrases found on the pages, with the page count for each. */
function phrases(pages: Page[], res: RegExp[]): { quoted: string[]; on: string[] } {
  const quoted = new Map<string, string>();
  const on: string[] = [];
  for (const p of pages) {
    for (const re of res) {
      const m = p.text.match(re);
      if (!m) continue;
      quoted.set(m[0].toLowerCase(), m[0]);
      on.push(p.url);
    }
  }
  return { quoted: [...quoted.values()], on };
}

/** Registration numbers differ by state, so look for a code with digits near the word RERA, or a known state pattern. */
export function hasReraNumber(page: string): boolean {
  const text = page.replace(/(?<![\w/-])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, " "); // phone numbers
  if (/\b(?:P\d{11}|TN\/\d+\/[A-Z]+\/\d+|PRM\/KA\/RERA\/|PR\/GJ\/|RAJ\/P\/\d{4}|[A-Z]{2,5}RERA[A-Z]*\d{3,})/i.test(text)) return true;
  for (const m of text.matchAll(/\bRERA\b(.{0,70})/gi)) {
    for (const code of m[1].match(/[A-Z0-9][A-Z0-9/-]{4,}/gi) ?? []) {
      const digits = code.replace(/\D/g, "");
      const url = /^(?:https?|www)/i.test(code);
      if (digits.length >= 3 && !url && !/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(code)) return true;
    }
  }
  return false;
}

function estate(pages: Page[], { home, limited }: Context): Found[] {
  const out: Found[] = [];
  const projects = pages.filter((p) => p.url !== home && /project|villa|apartment|\bflats?\b|\bplots?\b|residenc|\bbhk\b|township/i.test(label(p)) && !/blog|news|contact|about|privacy|terms/i.test(label(p)));
  const missing = projects.filter((p) => !hasReraNumber(p.text));
  if (!limited && missing.length) {
    out.push({ id: "estate-rera", title: `We didn’t find a RERA number on ${missing.length} project ${missing.length === 1 ? "page" : "pages"}`, detail: "It may be inside a picture, which this check can’t read. Buyers look for it as text on the page.", pages: urls(missing) });
  } else if (!limited && !projects.length && !pages.some((p) => hasReraNumber(p.text))) {
    out.push({ id: "estate-rera", title: "We didn’t find a RERA number", detail: "We looked on every page we read. It may be inside a picture, which this check can’t read.", pages: [home] });
  }
  const claims = phrases(pages, [/\b(?:assured|guaranteed)\s+(?:rental\s+)?(?:returns?|income|appreciation|rent(?:al)?s?)\b/i, /\brisk[- ]free\s+(?:investment|returns?)\b/i, /\bdouble your (?:money|investment)\b/i]);
  if (claims.on.length) out.push({ id: "estate-claims", title: "Some investment claims are worth a second look", detail: `We found ${list(claims.quoted.map((q) => `“${q}”`), "and")}.`, pages: claims.on });
  const DATED = /\b(?:prices?|rates?|cost|updated|valid|effective|as (?:on|of|per)|w\.?e\.?f)\b.{0,50}\b20\d\d\b/i;
  const undated = pages.filter((p) => PRICE.test(p.text) && !/privacy|terms/i.test(label(p)) && !DATED.test(p.text));
  if (undated.length) out.push({ id: "estate-price-date", title: "We didn’t find a date beside your prices", detail: "A line such as “Prices as of December 2026” tells buyers the figure is current.", pages: urls(undated) });
  return out;
}

function shop(pages: Page[], { home, limited }: Context): Found[] {
  if (limited) return [];
  const isProduct = (p: Page) => /\/(?:products?|shop|item|p)\/[^/]+/i.test(new URL(p.url).pathname);
  const links = pages.flatMap((p) => p.links.filter((l) => l.inFooter || isProduct(p)).map((l) => `${l.text} ${decode(l.href)}`));
  const missing = ([["returns", /return|refund|exchange/i], ["delivery", /deliver|shipping|dispatch/i], ["contact", /contact|support|help|customer[- ]care|reach us/i]] as const).filter(([, re]) => !links.some((l) => re.test(l))).map(([k]) => k);
  if (!missing.length) return [];
  return [{ id: "shop-pages", title: `We didn’t find a ${list(missing)} page link`, detail: "We looked in the footer and on product pages, where shoppers check before they pay.", pages: [home] }];
}

function edu(pages: Page[], { home, now, limited }: Context): Found[] {
  const out: Found[] = [];
  const last = now.getUTCFullYear() - 1;
  const yy = String(now.getUTCFullYear()).slice(2);
  const year = `${last}(?!\\s*[-–/]\\s*(?:20)?${yy})(?!\\d)`; // "2025-26" still covers this year
  const topic = "(?:admissions?|appl(?:y|ications?)|enrol\\w*|intake|last date|deadline|batch|entrance)";
  const stale = new RegExp(`\\b${topic}\\b[^.]{0,50}\\b${year}|\\b${year}[^.]{0,30}\\b${topic}\\b`, "i");
  const old = pages.filter((p) => /admission|apply|enrol|intake|course|program/i.test(label(p)) && stale.test(p.text));
  if (old.length) out.push({ id: "edu-dates", title: `Admission pages still mention ${last}`, detail: "Check whether these dates should be for the next intake.", pages: urls(old) });
  const FEES = /\bfees?\b|fee[-_ ]?structure|tuition/i;
  if (!limited && !pages.some((p) => FEES.test(label(p)) || p.links.some((l) => FEES.test(`${l.text} ${decode(l.href)}`)))) {
    out.push({ id: "edu-fees", title: "We didn’t find a fees page", detail: "Fees are one of the first things students and parents look for.", pages: [home] });
  }
  const claims = phrases(pages, [/\b100\s?%\s*(?:\w+\s+)?(?:placements?|pass|results?|success|job)\b/i, /\b(?:guaranteed|assured)\s+(?:placements?|jobs?|admissions?|results?|ranks?)\b/i, /\b(?:job|placement)\s+guarantee\b/i]);
  if (claims.on.length) out.push({ id: "edu-claims", title: "Success claims need proof beside them", detail: `We found ${list(claims.quoted.map((q) => `“${q}”`), "and")}.`, pages: claims.on });
  return out;
}

function hasAddress(p: Page): boolean {
  return (
    /"streetAddress"\s*:\s*"[^"]/.test(p.jsonLd) ||
    p.links.some((l) => /maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\./i.test(l.href)) ||
    /\b(?:road|rd|street|st|nagar|floor|colony|cross|avenue|layout|sector|salai|marg)\b.{0,80}\b[1-9]\d{2}\s?\d{3}\b(?!\d)/i.test(p.text)
  );
}
const hasHours = (p: Page) => TIME.test(p.text) || /"openingHours/.test(p.jsonLd);

function fit(pages: Page[], { home, limited }: Context): Found[] {
  if (limited) return [];
  const missing = [
    pages.some(hasHours) ? "" : "timings",
    pages.some((p) => PRICE.test(p.text)) ? "" : "prices",
    pages.some(hasAddress) ? "" : "a branch address",
  ].filter(Boolean);
  if (!missing.length) return [];
  return [{ id: "fit-basics", title: `We didn’t find ${list(missing)}`, detail: "These may be inside a picture, which this check can’t read. People compare them before they visit.", pages: [home] }];
}

function food(pages: Page[], { home, limited }: Context): Found[] {
  const out: Found[] = [];
  const isFile = (href: string) => /\.(?:pdf|jpe?g|png|webp)(?:$|\?)/i.test(href);
  const files = pages.flatMap((p) => p.links.filter((l) => isFile(l.href) && /menu/i.test(`${l.text} ${decode(l.href)}`)).map((l) => ({ url: l.href, on: p.url })));
  const menuPages = pages.filter((p) => /menu/i.test(label(p)));
  const pictureOnly = menuPages.filter((p) => p.images.length > 0 && p.mainText.length < 200);
  const readable = pages.some((p) => (p.text.match(/(?:₹|\bRs\.?|\bINR)\s*\d/gi)?.length ?? 0) >= 4) || menuPages.some((p) => p.mainText.length >= 200);
  if (!readable && (files.length || pictureOnly.length)) {
    const pdf = files.some((f) => /\.pdf/i.test(f.url));
    out.push({ id: "food-menu", title: `We only found your menu as a ${files.length ? (pdf ? "PDF" : "picture") : "picture"}`, detail: "Guests must pinch and zoom on a phone, and Google finds it harder to read each dish.", pages: [...files.map((f) => f.on), ...urls(pictureOnly)] });
  }
  if (!limited && !pages.some(hasHours)) out.push({ id: "food-hours", title: "We didn’t find opening hours", detail: "They may be inside a picture, which this check can’t read.", pages: [home] });
  return out;
}

const PHONE = /(?<![\w/-])(?:\+?\d{1,3}[\s-]?)?(?:0?\d{2,5}[\s-]?)?\d{3,5}[\s-]?\d{4,5}(?![\w-])/g;
const hasPhone = (p: Page) =>
  p.links.some((l) => /^tel:/i.test(l.raw) || /(?:wa\.me\/|whatsapp\.com\/send\?.*phone=)\+?\d/i.test(l.raw)) ||
  /"telephone"\s*:\s*"[^"]/.test(p.jsonLd) ||
  (p.text.match(PHONE) ?? []).some((m) => /^\d{10,13}$/.test(m.replace(/\D/g, "")));

function other(pages: Page[], { home, limited }: Context): Found[] {
  if (limited) return [];
  const missing = [pages.some(hasPhone) ? "" : "a phone number", pages.some(hasAddress) ? "" : "an address", pages.some(hasHours) ? "" : "opening hours"].filter(Boolean);
  if (!missing.length) return [];
  return [{ id: "other-basics", title: `We didn’t find ${list(missing)}`, detail: "These may be inside a picture, which this check can’t read. Visitors look for them before they get in touch.", pages: [home] }];
}

export function industryFindings(industry: IndustryKey, pages: Page[], context: Context): Finding[] {
  const run = { health: () => [], estate, shop, edu, fit, food, other }[industry];
  return run(pages, context).map((f) => ({ ...f, level: "check", area: "Details" }));
}
