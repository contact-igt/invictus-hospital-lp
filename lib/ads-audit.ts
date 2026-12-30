// What the team notes down for an ads audit, before, during and after the call. No server code here.
import { CHECKLIST } from "./hospital-ads";

export const BEFORE = [
  { key: "b_live", text: "Live Meta and Google ads viewed" },
  { key: "b_tried", text: "Website and form tried on a phone" },
  { key: "b_profile", text: "Google profile checked" },
  { key: "b_wording", text: "Advertising wording reviewed" },
] as const;
export const ASK = [
  { key: "q_spend", text: "Monthly ad spend, in rupees", total: true },
  { key: "q_runs", text: "Who runs the ads?", total: false },
  { key: "q_answers", text: "Who answers enquiries?", total: false },
  { key: "q_fast", text: "How fast?", total: false },
  { key: "q_after", text: "What happens after hours?", total: false },
  { key: "q_enquired", text: "Enquired last month", total: true },
  { key: "q_booked", text: "Booked last month", total: true },
  { key: "q_walked", text: "Walked in last month", total: true },
] as const;
export const OUTCOMES = { help: "Wants our help with the fixing", decide: "Has the fix and will decide" } as const;
export type Outcome = keyof typeof OUTCOMES;

export type Group = (typeof CHECKLIST)[number]["key"];
type Tick = (typeof BEFORE)[number]["key"] | "test_ok" | "test_done";
type Text = (typeof ASK)[number]["key"] | "b_notes" | `f_${Group}` | `x_${Group}` | "fixes";
/** `f_` is what we found in a group and `x_` is its fix. `fixes` holds one fix on each line, in order. */
export type AdsAudit = Partial<Record<Tick, boolean> & Record<Text, string>> & { outcome?: Outcome };
export type AdsKey = keyof AdsAudit;

const TICKS = new Set<string>([...BEFORE.map((b) => b.key), "test_ok", "test_done"]);
const TOTALS = new Set<string>(ASK.filter((a) => a.total).map((a) => a.key));
const TEXTS = new Set<string>([...ASK.map((a) => a.key), "b_notes", "fixes", ...CHECKLIST.flatMap((g) => [`f_${g.key}`, `x_${g.key}`])]);

/** The notes with one answer changed, or null when the answer isn't one we know. */
export function withAnswer(now: AdsAudit | undefined, key: unknown, value: unknown): AdsAudit | null {
  if (typeof key !== "string") return null;
  if (key === "outcome") return value === null || (typeof value === "string" && Object.hasOwn(OUTCOMES, value)) ? { ...now, outcome: (value as Outcome | null) ?? undefined } : null;
  if (TICKS.has(key)) {
    if (typeof value !== "boolean" || (key === "test_done" && value && !now?.test_ok)) return null;
    return { ...now, [key]: value, ...(key === "test_ok" && !value ? { test_done: false } : {}) };
  }
  if (!TEXTS.has(key) || typeof value !== "string") return null;
  // Totals are numbers only, so no name can end up in them.
  return { ...now, [key]: TOTALS.has(key) ? value.replace(/\D/g, "").slice(0, 12) : value.slice(0, 4000) };
}
