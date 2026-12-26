const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

function make(y: number, m: number, d: number): Date | null {
  const date = new Date(Date.UTC(y, m, d));
  return y >= 1995 && date.getUTCMonth() === m && date.getUTCDate() === d ? date : null;
}

/** Dates written with a month name, or as 2026-03-12. Skips 03/04/2026, which can mean two different days. */
export function datesInText(text: string): Date[] {
  const found: (Date | null)[] = [];
  const month = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]+${MONTH}\\.?[\\s,.-]+(20\\d{2})\\b`, "gi"))) found.push(make(+m[3], month(m[2]), +m[1]));
  for (const m of text.matchAll(new RegExp(`\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`, "gi"))) found.push(make(+m[3], month(m[1]), +m[2]));
  for (const m of text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) found.push(make(+m[1], +m[2] - 1, +m[3]));
  return found.filter((d): d is Date => d !== null);
}

/** Dates from page code, such as "2026-03-12T09:00:00+05:30" or "Thu, 12 Mar 2026 09:00:00 GMT". */
export function machineDate(value: string): Date | null {
  const v = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}|^[a-z]{3},? \d{1,2} [a-z]{3} \d{4}/i.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1995 ? null : d;
}

export function newest(dates: (Date | null)[], now: Date): Date | null {
  const latest = now.getTime() + 86_400_000; // a date in the future is an event, not a post
  return dates.reduce<Date | null>((best, d) => (d && d.getTime() <= latest && (!best || d > best) ? d : best), null);
}

export function olderThanMonths(d: Date, months: number, now: Date): boolean {
  const limit = new Date(now);
  limit.setUTCMonth(limit.getUTCMonth() - months);
  return d < limit;
}
