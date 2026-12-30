// Dates for the booking page. Times are kept in UTC and shown in Chennai time.
export const CHENNAI = "Asia/Kolkata";
const parts = (iso: string, zone: string, o: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...o }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]));

/** 2027-01-05 */
export const dayKey = (iso: string, zone = CHENNAI) => {
  const p = parts(iso, zone, { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${p.year}-${p.month}-${p.day}`;
};
/** Tue, 5 January */
export const dayName = (iso: string, zone = CHENNAI) => {
  const p = parts(iso, zone, { weekday: "short", day: "numeric", month: "long" });
  return `${p.weekday}, ${p.day} ${p.month}`;
};
/** 11:30 am */
export const clock = (iso: string, zone = CHENNAI) => {
  const p = parts(iso, zone, { hour: "numeric", minute: "2-digit", hour12: true });
  return `${p.hour === "0" ? "12" : p.hour}:${p.minute} ${p.dayPeriod.toLowerCase().replace(/[^apm]/g, "")}`;
};
export const fullTime = (iso: string, zone = CHENNAI) => `${dayName(iso, zone)}, ${clock(iso, zone)}`;

export const isMonth = (v: unknown): v is string => typeof v === "string" && /^20\d\d-(?:0[1-9]|1[0-2])$/.test(v);
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
/** Midnight in Chennai on the 1st of the month. India has no summer time. */
export const monthStart = (month: string) => new Date(`${month}-01T00:00:00+05:30`);
export const monthName = (month: string) => new Date(`${month}-15T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** Calendar squares for a month, Monday first. `null` is an empty square before the 1st. */
export function monthDays(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const before = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>(before).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
type Words = { title: string; details: string; place?: string };
/** Opens Google Calendar with the call filled in. */
export const googleCalendarLink = (o: { start: string; end: string } & Words) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", ctz: CHENNAI, text: o.title, dates: `${stamp(new Date(o.start))}/${stamp(new Date(o.end))}`, details: o.details, ...(o.place ? { location: o.place } : {}) })}`;
/** A calendar file for "Add to calendar". */
export function calendarFile(o: { id: string; start: string; end: string; meet: boolean; now?: Date; words?: Words }): string {
  const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  // Long lines are folded, as calendar apps expect. Counted in letters, so no letter is cut in half.
  const fold = (line: string) => [...line].reduce((out, c, i) => out + (i && i % 60 === 0 ? "\r\n " : "") + c, "");
  const { title, details, place } = o.words ?? {};
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Invictus Global Tech//Website report//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${o.id}@invictusglobaltech.com`, `DTSTAMP:${stamp(o.now ?? new Date())}`, `DTSTART:${stamp(new Date(o.start))}`, `DTEND:${stamp(new Date(o.end))}`,
    title ? fold(`SUMMARY:${esc(title)}`) : "SUMMARY:Website report call with Invictus", details ? fold(`DESCRIPTION:${esc(details)}`) : `DESCRIPTION:${o.meet ? "The Google Meet link is in your email from Calendly." : "The joining details are in your email from Calendly."}`,
    ...(place ? [fold(`LOCATION:${esc(place)}`)] : o.meet ? ["LOCATION:Google Meet"] : []), "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

// ---- Days in the panel. A day is written 2027-01-05 and always means the day in India.
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 0 is Sunday. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const mondayOf = (day: string) => addDays(day, -((weekday(day) + 6) % 7));
/** India time on a day, kept in UTC. */
export const istTime = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:30`).toISOString();
export const isDay = (v: unknown): v is string => typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;
/** 15:30 */
export const hhmmOf = (iso: string) => {
  const p = parts(iso, CHENNAI, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${p.hour}:${p.minute}`;
};
/** Mon 28 Dec, 11:30 am */
export const shortTime = (iso: string) => {
  const p = parts(iso, CHENNAI, { weekday: "short", day: "numeric", month: "short" });
  return `${p.weekday} ${p.day} ${p.month.slice(0, 3)}, ${clock(iso)}`;
};
const LONG: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
/** Monday 4 January */
export const longDate = (iso: string) => dayName(iso).replace(/^(\w+),/, (_, d: string) => LONG[d]);
