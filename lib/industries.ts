// Every word that changes with the chosen industry. Edit text here; the layout doesn't need touching.

export const INDUSTRY_KEYS = ["health", "estate", "shop", "edu", "fit", "food", "other"] as const;
export type IndustryKey = (typeof INDUSTRY_KEYS)[number];

export type Industry = {
  tab: string;
  /** Used in WhatsApp messages: "for a hospital or clinic". */
  business: string;
  /** Headline. `accent` is the word set in the italic serif. */
  headline: { line1: string; before: string; accent: string; after: string };
  who: string;
  exampleSite: string;
  search: { query: string; result: string; you: string };
  wording: { title: string; title2: string; body: string };
  /** The choice shown in step 2. */
  option: string;
  /** Website selected in "Real websites", when we have a matching one. */
  site?: "pixel" | "petmart" | "vls" | "phoenix";
};

export const INDUSTRIES: Record<IndustryKey, Industry> = {
  health: {
    tab: "Hospitals",
    business: "a hospital or clinic",
    headline: { line1: "Your hospital is open.", before: "Is your ", accent: "website", after: " working?" },
    who: "patients",
    exampleSite: "yourhospital.com",
    search: { query: "eye hospital near me", result: "Eye hospital, open today", you: "Your Hospital" },
    wording: {
      title: "Is your wording ready",
      title2: "for the new NMC guidelines?",
      body: "We flag words worth reviewing, page by page. This is our own review, not an official NMC audit.",
    },
    option: "Hospital or clinic",
    site: "pixel",
  },
  estate: {
    tab: "Real estate",
    business: "a real estate business",
    headline: { line1: "Your homes look stunning.", before: "Does your ", accent: "website?", after: "" },
    who: "buyers",
    exampleSite: "yourproject.com",
    search: { query: "3 BHK villas in OMR", result: "Villas ready to move in", you: "Your Project" },
    wording: {
      title: "Can buyers see your RERA",
      title2: "number on every project?",
      body: "We check for the registration number, the last price update and claims worth a second look.",
    },
    option: "Real estate",
  },
  shop: {
    tab: "E-commerce",
    business: "an online store",
    headline: { line1: "They added to cart.", before: "", accent: "Then what?", after: "" },
    who: "shoppers",
    exampleSite: "yourstore.com",
    search: { query: "dog grooming brush", result: "Grooming brush, next‑day delivery", you: "Your Store" },
    wording: {
      title: "Can shoppers find returns",
      title2: "and support before they pay?",
      body: "We check returns, delivery, contact details and the steps from product to payment.",
    },
    option: "E-commerce",
    site: "petmart",
  },
  edu: {
    tab: "Education",
    business: "an education business",
    headline: { line1: "Admissions are open.", before: "Can students ", accent: "find you?", after: "" },
    who: "students",
    exampleSite: "yourcollege.com",
    search: { query: "data science course fees", result: "Data science course and fees", you: "Your Campus" },
    wording: {
      title: "Are your fees, dates and",
      title2: "result claims up to date?",
      body: "We flag last year’s dates, missing fees and success claims that need proof beside them.",
    },
    option: "Education",
    site: "vls",
  },
  fit: {
    tab: "Fitness",
    business: "a gym or fitness studio",
    headline: { line1: "They searched for a gym.", before: "Did they ", accent: "find yours?", after: "" },
    who: "members",
    exampleSite: "yourgym.com",
    search: { query: "gym near me with trainer", result: "Gym with personal training", you: "Your Gym" },
    wording: {
      title: "Can people see prices,",
      title2: "timings and nearest branch?",
      body: "We check every branch page, the trial form and before-and-after claims.",
    },
    option: "Fitness",
    site: "phoenix",
  },
  food: {
    tab: "Restaurants",
    business: "a restaurant",
    headline: { line1: "Your food looks great.", before: "Does your ", accent: "menu page?", after: "" },
    who: "guests",
    exampleSite: "yourrestaurant.com",
    search: { query: "dosa restaurant near me", result: "South Indian restaurant, open now", you: "Your Restaurant" },
    wording: {
      title: "Does your menu match",
      title2: "what you serve today?",
      body: "We check prices, timings, table booking and whether the menu opens on a phone.",
    },
    option: "Restaurant",
  },
  other: {
    tab: "Other",
    business: "my business",
    headline: { line1: "They looked you up.", before: "Did your ", accent: "website", after: " help?" },
    who: "visitors",
    exampleSite: "yourbusiness.com",
    search: { query: "interior designer near me", result: "Interior designer, open today", you: "Your Business" },
    wording: {
      title: "Can visitors find your",
      title2: "prices and contact details?",
      body: "We check your contact details, prices, page dates and any claim that needs proof beside it.",
    },
    option: "Other",
  },
};

export const isIndustry = (v: unknown): v is IndustryKey => typeof v === "string" && (INDUSTRY_KEYS as readonly string[]).includes(v);
/** Anything we don't recognise opens on hospitals. */
export const toIndustry = (v: unknown): IndustryKey => (isIndustry(v) ? v : "health");

/** "Interior design" when typed under Other, else the industry's own name. */
export const industryName = (k: IndustryKey, typed = "") => (k === "other" && typed ? typed : INDUSTRIES[k].option);
