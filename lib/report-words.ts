// Plain words for the call: what a visitor runs into, the fix, and a short name for the work.
import type { Area, Finding } from "./audit";

type Words = { task: string; sees?: string; fix?: string };
export const WORDS: Record<string, Words> = {
  // Can be "Fix now", so each has all three
  "whatsapp-broken": { task: "WhatsApp button", sees: "An error instead of a chat with you", fix: "Point it to your WhatsApp, and test it on a phone" },
  "call-broken": { task: "Call button", sees: "A call that doesn’t connect", fix: "Put the right number in the button, and test it on a phone" },
  "call-missing": { task: "Tap-to-call numbers", sees: "A number they must copy by hand to call you", fix: "Make every phone number tap to call" },
  "links-broken": { task: "Links to missing pages", sees: "A “page not found” message", fix: "Point each link to the right page, or bring the page back" },
  "review-link": { task: "Google review link", sees: "A Google page without your reviews", fix: "Link straight to your Google reviews" },
  "robots-home": { task: "Homepage blocked from Google", sees: "Other businesses in Google, not your homepage", fix: "Change the robots.txt rule that blocks it" },
  "noindex-home": { task: "Homepage hidden from Google", sees: "Other businesses in Google, not your homepage", fix: "Remove the “noindex” mark from the homepage" },
  "sitemap-broken": { task: "Sitemap", sees: "Nothing on the page. Google may miss some of your pages", fix: "Publish a working sitemap and link it in robots.txt" },
  title: { task: "Page titles", sees: "An unclear line in Google’s results", fix: "Write a title for each page" },
  "pictures-broken": { task: "Missing pictures", sees: "An empty box where a picture should be", fix: "Put the missing pictures back" },
  "mobile-speed": { task: "Phone speed", sees: "A long wait on a phone before the page is ready", fix: "Make pictures lighter and load less at the start" },
  viewport: { task: "Phone screen setting", sees: "Tiny text and buttons on a phone", fix: "Add the phone screen setting and check each page on a phone" },
  "viewport-fixed": { task: "Phone screen setting", sees: "A page that doesn’t fit the phone", fix: "Let the page adjust to the phone’s width" },
  https: { task: "Secure connection", sees: "A “Not secure” warning beside your address", fix: "Turn on the secure connection for every page" },
  "privacy-missing": { task: "Privacy policy", sees: "No page saying how you use their details", fix: "Add a privacy policy page and link it in the footer" },
  // Always "Review"
  "whatsapp-missing": { task: "WhatsApp button" }, "form-missing": { task: "Enquiry form" }, "links-dead": { task: "Links that may go nowhere" }, "links-mismatch": { task: "Links to the wrong page" },
  "phone-differs": { task: "Phone number on every page" }, "hours-differ": { task: "Opening hours" }, "reviews-differ": { task: "Google review count" },
  "robots-blocked": { task: "Pages blocked by robots.txt" }, noindex: { task: "Hidden pages" }, sitemap: { task: "Sitemap" }, thin: { task: "Pages with little text" },
  "title-same": { task: "Shared page titles" }, description: { task: "Google descriptions" }, h1: { task: "Main headings" }, alt: { task: "Picture descriptions" }, slow: { task: "Homepage speed" },
  wording: { task: "Wording review" }, "form-consent": { task: "Consent on forms" }, "blog-old": { task: "New blog articles" }, "blog-undated": { task: "Dates on the blog" },
  "estate-rera": { task: "RERA numbers" }, "estate-claims": { task: "Investment claims" }, "estate-price-date": { task: "Date beside prices" },
  "shop-pages": { task: "Returns, delivery and contact links" }, "edu-dates": { task: "Admission dates" }, "edu-fees": { task: "Fees page" }, "edu-claims": { task: "Success claims" },
  "fit-basics": { task: "Timings, prices and address" }, "other-basics": { task: "Phone, address and hours" }, "food-menu": { task: "Menu as a web page" }, "food-hours": { task: "Opening hours" },
};
export const wordsFor = (f: Finding) => ({ task: WORDS[f.id]?.task ?? f.title, sees: WORDS[f.id]?.sees ?? f.detail, fix: WORDS[f.id]?.fix ?? "We go through the fix together" });

type Stop = { name: string; areas: Area[]; ids?: string[] };
/** The four steps a visitor takes, and the parts of the check that belong to each. */
const PATH: Stop[] = [
  { name: "Searches", areas: ["Google visibility", "SEO"] },
  { name: "Opens the site", areas: ["Speed", "Mobile", "Pictures"], ids: ["https"] },
  { name: "Reads", areas: ["Links", "Facts", "Wording", "Details", "Blog"] },
  { name: "Contacts you", areas: ["Contact", "Privacy"] },
];
/** The most serious finding at each step. Findings come with "Fix now" first, and only those count as stuck. */
export const visitorPath = (findings: Finding[]) =>
  PATH.map((s) => {
    const found = findings.find((f) => (PATH.some((x) => x.ids?.includes(f.id)) ? !!s.ids?.includes(f.id) : s.areas.includes(f.area)));
    return { name: s.name, stuck: found?.level === "fix", note: !found ? "No problem found here" : found.level === "fix" ? found.title : `To review: ${found.title}` };
  });

/** The work in three steps, in the order we would do it. */
export function plan(findings: Finding[]) {
  const google = (f: Finding) => f.area === "Google visibility" || f.area === "SEO";
  const tasks = (list: Finding[]) => [...new Set(list.map((f) => wordsFor(f).task))];
  return [
    { title: "Fix what’s broken", object: "button", tasks: tasks(findings.filter((f) => f.level === "fix" && !google(f))) },
    { title: "Help Google read it", object: "steps", tasks: tasks(findings.filter(google)) },
    { title: "Keep it fresh", object: "note", tasks: tasks(findings.filter((f) => f.level === "check" && !google(f))) },
  ];
}
const NUMBERS = ["Nothing", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
export const attention = (n: number) => (n === 1 ? "One thing needs" : `${NUMBERS[n] ?? n} ${n ? "things need" : "needs"}`);

/** "12500" becomes "₹12,500". Null when it isn't an amount. */
export function rupees(typed: string): string | null {
  const n = typed.replace(/[₹,\s]|\/-$|^rs\.?/gi, "");
  return /^[1-9]\d{2,7}$/.test(n) ? `₹${Number(n).toLocaleString("en-IN")}` : null;
}
