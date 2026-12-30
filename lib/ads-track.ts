// The ad a visitor came from, and what Meta is told. Runs in the browser. No names, numbers or emails ever go in an event.
import { ALL_AD_FIELDS } from "./details";
import { CONTENT_NAME } from "./hospital-ads";

const KEY = "invictus-ad", DAYS = 30;
type Ads = Record<string, string>;
const inAddress = (): Ads => {
  const q = new URLSearchParams(location.search);
  return Object.fromEntries(ALL_AD_FIELDS.flatMap((k) => (q.get(k) ? [[k, q.get(k)!.slice(0, 200)]] : [])));
};
const saved = (): Ads | null => {
  try {
    const { at, ads } = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {};
    return ads && Date.now() - at < DAYS * 86_400_000 ? ads : null;
  } catch {
    return null; // storage can be blocked
  }
};
/** Remembers the ad of the first visit, so it isn't lost when the visitor looks around or comes back later. */
export function rememberAd() {
  const ads = inAddress();
  if (!Object.keys(ads).length || saved()) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ads }));
  } catch {}
}
export const firstAd = (): Ads => saved() ?? inAddress();
/** The same marks for the next page's address: every utm_, fbclid and gclid. */
export function adQuery(): string {
  const all = [...new URLSearchParams(location.search)].filter(([k]) => /^(utm_\w+|fbclid|gclid)$/.test(k));
  const q = new URLSearchParams(all.length ? all : firstAd()).toString();
  return q ? `?${q}` : "";
}
export const tellMeta = (event: "Lead" | "Schedule") => (window as { fbq?: (...a: unknown[]) => void }).fbq?.("track", event, { content_name: CONTENT_NAME });
/** Marks the lead as "asked on WhatsApp". Never holds up the link. */
export const askedAboutAudit = () => void fetch("/api/hospital-ads", { method: "POST", headers: { "content-type": "application/json" }, body: '{"asked":true}', keepalive: true }).catch(() => {});
