// Names, limits, prices and items for /packages and the last slide of the call. Change prices here only.
import type { IndustryKey } from "./industries";

export const ROWS = ["Pages", "Basic SEO", "Google profile", "Blog", "Backlinks", "Media link", "Paid PR article"] as const;
export type Package = {
  name: string;
  limit: string;
  price: { label: string; amount: string };
  /** One value for each of ROWS, in the same order. "No" is shown quietly. */
  items: [string, string, string, string, string, string, string];
  button: string;
};

export const PACKAGES: Package[] = [
  { name: "Starter", limit: "For up to 5 pages", price: { label: "Starts from", amount: "₹18,999" }, items: ["Up to 5", "Every page", "No", "No", "5", "No", "No"], button: "Ask for Starter" },
  { name: "Growth", limit: "For up to 10 pages", price: { label: "For up to 10 pages", amount: "₹25,000" }, items: ["Up to 10", "Every page", "Set up", "2 articles", "10", "No", "No"], button: "Ask for Growth" },
  { name: "Complete", limit: "For up to 20 pages", price: { label: "For up to 20 pages", amount: "₹28,999" }, items: ["Up to 20", "Every page", "Set up", "4 articles", "20", "1", "1"], button: "Ask for Complete" },
  { name: "Enterprise", limit: "For more than 20 pages", price: { label: "For more than 20 pages", amount: "Custom" }, items: ["20+", "Monthly", "Every branch", "Monthly", "Monthly", "Several", "Several"], button: "Talk to sales" },
];

export const DOCTOR_PAGE = {
  price: "₹8,999",
  body: "One page about one doctor. Patients read your story and book, all in one place.",
  items: ["Your story, qualifications and registration number", "Services, clinic locations and timings", "Appointment button to WhatsApp", "Basic SEO for your name"],
  example: "https://senthil.ophthall.in",
};

/** The amounts above are for healthcare websites. Everyone else gets a quote. */
const PRICED: IndustryKey[] = ["health"];
export const showsPrices = (industry: IndustryKey) => PRICED.includes(industry);
export const priceFor = (p: Package, industry: IndustryKey) => (showsPrices(industry) || p.name === "Enterprise" ? p.price : { label: p.limit, amount: "Get a quote" });
export const priceNote = (industry: IndustryKey) =>
  showsPrices(industry) ? "Healthcare prices, plus GST. Terms and conditions apply." : "Tell us what you need and we’ll send one clear price.";
