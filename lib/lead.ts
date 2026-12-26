import { toMessage, type Report } from "./audit";
import type { AD_FIELDS, Details } from "./details";
import { emailLead, emailReady, type EmailResult } from "./email";
import { allRows, dropRows, newId, read, saveRow, write } from "./store";
import { fullTime } from "./times";

export type Lead = Details & Record<(typeof AD_FIELDS)[number], string>;
export type Status = "no_booking" | "asked_whatsapp" | "booked";
export type Booking = { start: string; end: string; invitee: string; event: string; reschedule: string; meet: boolean };
export type LeadRecord = {
  id: string;
  createdAt: string;
  lead: Lead;
  report: Report | null;
  problem?: string;
  status: Status;
  /** Missing times mean the visitor booked in Calendly's own widget and we couldn't read the time. */
  booking?: Booking;
  note?: string;
  /** Added by the team before the call. */
  price?: string;
  /** The time of a call the visitor cancelled in Calendly. */
  cancelled?: string;
  /** What happened to the email about this new lead. Missing when email isn't set up. */
  email?: EmailResult;
};

/** The short version shown in the team's lists and charts. */
export type LeadRow = Pick<LeadRecord, "id" | "createdAt" | "status" | "booking" | "note" | "price" | "cancelled" | "email"> & { lead: Lead; checked: boolean; fix: number; review: number; problems: string[] };
export const toRow = (r: LeadRecord): LeadRow => {
  const { id, createdAt, status, booking, note, price, cancelled, email, lead, report } = r;
  const problems = report?.findings.map((f) => f.id) ?? [];
  const fix = report?.findings.filter((f) => f.level === "fix").length ?? 0;
  return { id, createdAt, status, booking, note, price, cancelled, email, lead, checked: !!report, fix, review: problems.length - fix, problems };
};

const DAYS = 90;
async function keep(r: LeadRecord): Promise<boolean> {
  const [kept] = await Promise.all([write(`lead-${r.id}`, r, DAYS * 86_400), saveRow(r.id, toRow(r))]);
  return kept;
}
/** Newest first. Leads older than 90 days are dropped. */
export async function leadRows(now = Date.now()): Promise<LeadRow[]> {
  const all = await allRows<LeadRecord, LeadRow>(toRow);
  const old = (r: LeadRow) => now - Date.parse(r.createdAt) > DAYS * 86_400_000;
  await dropRows(all.filter(old).map((r) => r.id));
  return all.filter((r) => !old(r)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export const readLead = (id: string) => read<LeadRecord>(`lead-${id}`);

/** Saves a new lead once. `saved`: your webhook or email accepted it. `kept`: the booking page can read it. */
export async function createLead(lead: Lead, report: Report | null, problem?: string, id = newId()) {
  const record: LeadRecord = { id, createdAt: new Date().toISOString(), lead, report, problem, status: "no_booking" };
  const [sent, kept] = await Promise.all([deliver(record, "created"), keep(record)]);
  if (sent.email) {
    record.email = sent.email;
    if (kept) await keep(record); // so the team can see when an email didn't go out
  }
  const { saved } = sent;
  return { record, saved, kept };
}

/** Changes the same lead. Nothing is sent when nothing changed, and a booking is never overwritten by a WhatsApp tap. */
export async function setStatus(record: LeadRecord, status: Status, more: Pick<LeadRecord, "booking" | "note"> = {}): Promise<LeadRecord> {
  if (record.status === "booked" && status !== "booked") return record;
  if (record.status === status && (status !== "booked" || record.booking?.start === more.booking?.start)) return record;
  const next = { ...record, ...more, status, ...(status === "booked" ? { cancelled: undefined } : {}) };
  await Promise.all([deliver(next, "updated"), keep(next)]);
  return next;
}
/** The visitor cancelled in Calendly, so they can pick a new time. */
export async function clearBooking(record: LeadRecord): Promise<LeadRecord> {
  const next: LeadRecord = { ...record, status: "no_booking", booking: undefined, cancelled: record.booking?.start };
  await Promise.all([deliver(next, "updated"), keep(next)]);
  return next;
}
export const setPrice = (record: LeadRecord, price: string) => keep({ ...record, price: price || undefined });

/** The website's own address, for links in messages. */
export const siteUrl = () => process.env.SITE_URL?.replace(/\/+$/, "") || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
export const messageFor = (r: LeadRecord) =>
  r.report ? toMessage(r.report) : r.problem ? `The automatic check couldn't finish: ${r.problem}. Please review this website by hand.` : "This person booked without running the check.";
export const statusText = (r: Pick<LeadRecord, "status" | "booking" | "cancelled">) =>
  r.status === "booked" ? (r.booking ? `Booked for ${fullTime(r.booking.start)}` : "Booked in Calendly") : r.cancelled ? "Cancelled the call" : r.status === "asked_whatsapp" ? "Asked on WhatsApp" : "Not booked";

/** Tells every channel that is set up. `saved` is true only if at least one accepted it. */
async function deliver(r: LeadRecord, event: "created" | "updated"): Promise<{ saved: boolean; email?: EmailResult }> {
  const { lead, report } = r;
  const hook = async () =>
    !!process.env.LEAD_WEBHOOK_URL &&
    post(
      process.env.LEAD_WEBHOOK_URL,
      {
        source: "website-audit", event, leadId: r.id, receivedAt: new Date().toISOString(),
        lead: { ...lead, booking_status: r.status, booking_time: r.booking?.start ?? "", note: r.note ?? "" },
        teamReport: `${siteUrl()}/team/report/${r.id}`, suggestedMessage: messageFor(r), report,
      },
      process.env.LEAD_WEBHOOK_SECRET ? { authorization: `Bearer ${process.env.LEAD_WEBHOOK_SECRET}` } : {},
    );
  const [hooked, email] = await Promise.all([hook(), emailReady() ? emailLead(r, event) : undefined]);
  return { saved: hooked || !!email?.ok, email };
}

async function post(url: string, body: unknown, headers: Record<string, string>): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000) });
    if (!res.ok) console.error("Lead delivery failed", res.status);
    return res.ok;
  } catch (e) {
    console.error("Lead delivery failed", e instanceof Error ? e.message : e);
    return false;
  }
}
