// Reads and checks what a visitor typed. Used by the form on the page and again on the server.
import { INDUSTRIES, isIndustry, toIndustry, type IndustryKey } from "./industries";

export type Field = "name" | "hospital" | "website" | "industry" | "industry_other" | "email" | "phone" | "consent";
export type Details = { name: string; hospital: string; website: string; industry: IndustryKey; industry_other: string; email: string; phone: string };
export const AD_FIELDS = ["utm_source", "utm_campaign", "utm_content", "fbclid"] as const;

/** Kept for ads audits as well. */
export const MORE_AD_FIELDS = ["utm_medium", "utm_term", "utm_id", "gclid"] as const;
export const ALL_AD_FIELDS = [...AD_FIELDS, ...MORE_AD_FIELDS] as const;

export const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@.,;<>"]{2,}$/;
export const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, max) : "");
export const phoneDigits = (v: string) => v.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "");

export function looksLikeWebsite(value: string): boolean {
  try {
    const v = value.trim();
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return /^[^\s.]+(\.[^\s.]+)+$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** The first thing to correct, or the cleaned details. */
export function readDetails(body: Record<string, unknown>): { problem: { field: Field; text: string } } | { details: Details } {
  const problem = (field: Field, text: string) => ({ problem: { field, text } });
  const industry = toIndustry(body.industry);
  const d = {
    name: text(body.name, 80), hospital: text(body.hospital, 120), website: text(body.website, 300),
    industry, industry_other: isIndustry(body.industry) && industry === "other" ? text(body.industry_other, 200) : "",
    email: text(body.email, 200), phone: text(body.phone, 20),
  };
  const digits = phoneDigits(d.phone);
  if (!looksLikeWebsite(d.website)) return problem("website", `Enter your website address, such as ${INDUSTRIES[industry].exampleSite}.`);
  if (!d.name) return problem("name", "Enter your name.");
  if (!d.hospital) return problem("hospital", "Enter your business name.");
  if (!EMAIL.test(d.email)) return problem("email", "Enter your email address, such as name@example.com.");
  if (!/^[6-9]\d{9}$/.test(digits)) return problem("phone", "Enter a 10-digit WhatsApp number.");
  if (body.consent !== true && body.consent !== "on") return problem("consent", "Tick the box so we can contact you about this report.");
  return { details: { ...d, phone: `+91${digits}` } };
}

/** Which ad the visitor came from. A missing or odd value is saved as empty text. It never stops a lead. */
export const readAds = (body: Record<string, unknown>) => Object.fromEntries(AD_FIELDS.map((k) => [k, text(body[k], 200)])) as Record<(typeof AD_FIELDS)[number], string>;
export const readAllAds = (body: Record<string, unknown>) => Object.fromEntries(ALL_AD_FIELDS.map((k) => [k, text(body[k], 200)])) as Record<(typeof ALL_AD_FIELDS)[number], string>;

export type AuditField = "name" | "phone" | "email" | "hospital" | "website" | "consent";
export type AuditProblems = Partial<Record<AuditField, string>>;
/** The form for a hospital ads audit: every box to correct at once, or the cleaned details. The website may be empty. */
export function readAuditForm(body: Record<string, unknown>): { problems: AuditProblems } | { details: Details } {
  const d = { name: text(body.name, 80), hospital: text(body.hospital, 120), website: text(body.website, 300), email: text(body.email, 200) };
  const digits = phoneDigits(text(body.phone, 20));
  const problems: AuditProblems = {
    ...(d.name ? {} : { name: "Enter your name." }),
    ...(/^[6-9]\d{9}$/.test(digits) ? {} : { phone: "Enter a 10-digit Indian mobile number." }),
    ...(EMAIL.test(d.email) ? {} : { email: "Enter your email address, such as name@example.com." }),
    ...(d.hospital ? {} : { hospital: "Enter your hospital’s name." }),
    ...(!d.website || looksLikeWebsite(d.website) ? {} : { website: "Check the website address, or leave it empty." }),
    ...(body.consent === true || body.consent === "on" ? {} : { consent: "Tick the box so we can contact you about the audit." }),
  };
  return Object.keys(problems).length ? { problems } : { details: { ...d, industry: "health", industry_other: "", phone: `+91${digits}` } };
}
