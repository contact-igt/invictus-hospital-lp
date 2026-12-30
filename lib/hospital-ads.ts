// Everything on /hospital-ads that changes from time to time. Edit it here; the layout doesn't need touching.
// Never put a hospital's name in CASES: not in the text, and not in a note beside it.

export const PHONE = { href: "tel:+916369757054", text: "+91 63697 57054" };
export const EMAIL = "contact@invictusglobaltech.com";
export const ADDRESS = "Invictus Global Tech Pvt Ltd, T. Nagar, Chennai";
export const ASK_AUDIT = "Hello Invictus, I’d like the free ads audit for my hospital.";
export const ASK_BOOKING = "Hello Invictus, I need help booking the free ads audit.";
/** What "Add to my calendar" writes. */
export const CALENDAR_WORDS = (join?: string) => ({
  title: "Free ads audit with Invictus Global Tech",
  details: `Join from a laptop with your ad account open. Keep last month’s ad spend and totals ready: enquired, booked, walked in.${join ? `\nMeeting link: ${join}` : ""}`,
  place: join,
});
/** Sent to Meta with every event from this page. */
export const CONTENT_NAME = "Hospital ads audit";

export const STATS = [
  { value: "40+", label: "Clients worked with" },
  { value: "12", label: "Eye hospitals and clinics" },
  { value: "3", label: "Years of client work" },
  { value: "15", label: "People on our team" },
];

export const PROMISES = ["Free, with no obligation", "Your ad account stays yours", "We never ask for passwords", "We never ask for patient names"];

/** Where each logo sits in public/images/logos.webp, which has 6 columns and 5 rows, counted from 0. */
export const LOGOS = [
  { name: "Pixel Eye Hospital", col: 0, row: 0 },
  { name: "The Birthwave", col: 5, row: 0 },
  { name: "Namokar Eye and Oculoplasty Centre", col: 2, row: 0 },
  { name: "Rio Hospital", col: 1, row: 0 },
  { name: "Neyani Eye Hospital", col: 3, row: 0 },
  { name: "Shanti EyeTech", col: 4, row: 0 },
  { name: "Dr. Aswini’s Naitrika", col: 1, row: 1 },
];

/** The large case study. `share` is the length of each bar, in percent. */
export const MAIN_CASE = {
  who: "An eye hospital, one year", value: "₹2.2 crore", what: "in revenue from about ₹30\u00a0lakh of ads",
  bars: [{ label: "Spent on ads", value: "₹30 lakh", share: 13.6 }, { label: "Revenue", value: "₹2.2 crore", share: 100 }],
  sum: "About ₹7 back for every ₹1 spent",
};
/** Keep `time` beside every number. */
export const CASES: { who: string; time: string; value: string; what: string; bars?: { label: string; height: number }[]; note?: string }[] = [
  { who: "Multi-specialty women’s hospital", time: "In 60 days", value: "2% to 23%", what: "of appointments now come from digital", bars: [{ label: "2%", height: 27 }, { label: "23%", height: 100 }] },
  { who: "Eye hospital in North India", time: "In under 90 days", value: "40% more", what: "appointments than before", bars: [{ label: "Before", height: 71 }, { label: "After", height: 100 }] },
  { who: "Eye hospital, two branches", time: "In 4 months", value: "₹71.5 lakh", what: "in surgery revenue from ₹10.3 lakh of ads", note: "August to November 2026, hospital records matched with ad reports. 7 times the spend, or 5.2 times leaving out patients first seen before August." },
];
export const CASES_NOTE = "Every hospital is different. These are past results, not a promise.";

/** The full checklist. The panel uses the same six groups during the call. */
export const CHECKLIST = [
  { key: "google", title: "Google Ads", items: ["Searches that cost you money", "Areas and hours the ads run", "What Google counts as a lead"] },
  { key: "meta", title: "Meta Ads", items: ["Who sees the ads", "Which videos and posters bring enquiries", "Instant form or your own page"] },
  { key: "page", title: "Your page", items: ["Speed on a phone", "Call, WhatsApp and form buttons", "Does it match the ad?"] },
  { key: "calls", title: "Calls and WhatsApp", items: ["Time to the first call", "Missed calls and evenings", "Second and third follow-ups"] },
  { key: "counting", title: "Counting", items: ["Which ad brought each patient", "Enquired, booked, walked in", "Fee and ad budget, kept apart"] },
  { key: "wording", title: "Wording", items: ["Claims and promises", "Before-and-after photos", "Patient reviews used in ads"] },
] as const;

export const QUESTIONS = [
  { q: "Is it really free?", a: "Yes. The audit and the call cost nothing. You pay only if you ask us to do the fixing." },
  { q: "We already have an agency. Is that a problem?", a: "No. We look at what’s running today and show you what to fix. If the ads are working, we’ll say so." },
  { q: "Do you need our ad account password?", a: "No, and please don’t send it. We start with what’s public. On the call, you open the account and share your screen." },
  { q: "Will you see patient details?", a: "No. We only ask for totals, such as how many enquired and how many came." },
  { q: "What if we don’t run ads yet?", a: "Book anyway. We’ll look at what patients near you search for, and what to get ready before you spend." },
  { q: "Do you only work with eye hospitals?", a: "Eye care is what we know best. We also work with maternity, women’s and children’s hospitals." },
];

// ---- Optional. Each one stays hidden while it is null. Fill them in with real things only, never samples.
/** `src` is an .mp4 file and `captions` a .vtt file. Both, and the poster, can be in /public or on another address. */
export const VIDEO: { src: string; poster: string; captions: string; title: string } | null = null;
/** The badge from your own Google Partner account. `image` is a file in /public. */
export const PARTNER_BADGE: { image: string; width: number; height: number; link: string } | null = null;
/** Exactly as it shows on the live Google profile. */
export const GOOGLE_RATING: { score: string; reviews: string; link: string } | null = null;
/** Only with the client's written permission. */
export const QUOTE: { text: string; name: string; role: string; writtenPermission: true } | null = null;
