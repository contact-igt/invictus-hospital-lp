// Numbers for the team's dashboard. Days are Chennai days.
import { calendlyReady, latest } from "./calendly";
import { INDUSTRIES, INDUSTRY_KEYS } from "./industries";
import { clearBooking, leadRows, readLead, setStatus, type LeadRow } from "./lead";
import { WORDS } from "./report-words";
import { dayKey, dayName } from "./times";

const DAY = 86_400_000;
export const RANGES = [7, 30, 90] as const;
export type Bar = { label: string; value: number };

const count = (keys: string[]): Bar[] => {
  const n = new Map<string, number>();
  for (const k of keys) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
};
/** The ad source a lead came with. Facebook adds its own mark even when the ad has no source set. */
export const sourceOf = ({ lead }: Pick<LeadRow, "lead">) => (lead.utm_source && lead.utm_source[0].toUpperCase() + lead.utm_source.slice(1)) || (lead.fbclid ? "Facebook or Instagram" : "No ad details");

export function numbers(all: LeadRow[], days: number, now = Date.now()) {
  const keys = Array.from({ length: days }, (_, i) => dayKey(new Date(now - (days - 1 - i) * DAY).toISOString()));
  const rows = all.filter((r) => dayKey(r.createdAt) >= keys[0]);
  const perDay = new Map(count(rows.map((r) => dayKey(r.createdAt))).map((b) => [b.label, b.value]));
  const name = (k: string) => dayName(`${k}T06:00:00Z`);
  // 90 separate columns can't be read, so they become weeks.
  const step = days > 31 ? 7 : 1;
  const time: Bar[] = [];
  for (let end = keys.length; end > 0; end -= step) {
    const part = keys.slice(Math.max(0, end - step), end);
    time.unshift({ label: step === 1 ? name(part[0]) : `${name(part[0]).slice(5)} to ${name(part.at(-1)!).slice(5)}`, value: part.reduce((n, k) => n + (perDay.get(k) ?? 0), 0) });
  }
  const booked = rows.filter((r) => r.status === "booked").length;
  return {
    leads: rows.length, booked, rate: rows.length ? Math.round((100 * booked) / rows.length) : null,
    whatsapp: rows.filter((r) => r.status === "asked_whatsapp").length, today: perDay.get(keys.at(-1)!) ?? 0,
    time, weekly: step === 7,
    industries: count(rows.map((r) => INDUSTRIES[r.lead.industry].tab)), sources: count(rows.map(sourceOf)).slice(0, 6),
    problems: count(rows.flatMap((r) => [...new Set(r.problems)].map((id) => WORDS[id]?.task ?? id))).slice(0, 6),
  };
}

export function search(rows: LeadRow[], q: { text: string; status: string; industry: string }): LeadRow[] {
  const words = q.text.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const all = [r.lead.name, r.lead.hospital, r.lead.email, r.lead.phone, r.lead.website, r.lead.industry_other].join(" ").toLowerCase();
    const state = r.status === "no_booking" && r.cancelled ? "cancelled" : r.status;
    return words.every((w) => all.includes(w)) && (!q.status || state === q.status) && (!(INDUSTRY_KEYS as readonly string[]).includes(q.industry) || r.lead.industry === q.industry);
  });
}

export function calls(rows: LeadRow[], now = Date.now()) {
  const timed = rows.filter((r) => r.booking).sort((a, b) => a.booking!.start.localeCompare(b.booking!.start));
  return {
    upcoming: timed.filter((r) => Date.parse(r.booking!.end) > now),
    past: timed.filter((r) => Date.parse(r.booking!.end) <= now).reverse(),
    untimed: rows.filter((r) => r.status === "booked" && !r.booking),
    cancelled: rows.filter((r) => r.cancelled).sort((a, b) => b.cancelled!.localeCompare(a.cancelled!)),
  };
}

const looked = new Map<string, number>();
/** Asks Calendly whether the next calls were moved or cancelled, at most once in 5 minutes each. */
export async function freshRows(): Promise<{ rows: LeadRow[]; stale: boolean }> {
  const rows = await leadRows();
  if (!calendlyReady()) return { rows, stale: false };
  const due = calls(rows).upcoming.filter((r) => Date.now() - (looked.get(r.id) ?? 0) > 5 * 60_000).slice(0, 12);
  let stale = false;
  await Promise.all(due.map(async (row) => {
    try {
      const now = await latest(row.booking!.invitee);
      const record = await readLead(row.id);
      if (record) await (now ? setStatus(record, "booked", { booking: now }) : clearBooking(record));
      looked.set(row.id, Date.now());
    } catch {
      stale = true;
    }
  }));
  return { rows: due.length ? await leadRows() : rows, stale };
}
