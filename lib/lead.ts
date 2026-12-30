import { toMessage, type Report } from "./audit";
import { statusOf, tidy, topProblems, typeOf, upgrade, type Crm, type Entry, type Lead, type LeadType, type Row } from "./crm";
import { emailLead, emailReady, type EmailResult } from "./email";
import { ALL_AD_FIELDS } from "./details";
import { later } from "./later";
import { panelSettings } from "./settings";
import { allRows, inTurn, newId, read, saveRow, write } from "./store";

export type { Booking, Lead, Row as LeadRow, Status } from "./crm";
export type LeadRecord = Crm & {
  report: Report | null;
  problem?: string;
  /** Added by the team before the call. */
  price?: string;
  /** What happened to the email about this new lead. Missing when email isn't set up. */
  email?: EmailResult;
};

/** The short version shown in the team's lists and charts. */
export const toRow = ({ report, problem: _, ...r }: LeadRecord): Row => {
  const problems = report?.findings.map((f) => f.id) ?? [];
  const fix = report?.findings.filter((f) => f.level === "fix").length ?? 0;
  return { ...upgrade(r), checked: !!report, fix, review: problems.length - fix, problems, found: topProblems(report?.findings) };
};

/** Saves the whole lead, for good. Call it only inside `change`, or for a lead nobody else has seen yet. */
async function keep(r: LeadRecord): Promise<boolean> {
  const [kept] = await Promise.all([write(`lead-${r.id}`, r), saveRow(r.id, toRow(r))]);
  return kept;
}
/** Every lead there ever was, newest first. */
export async function leadRows(): Promise<Row[]> {
  const all = await allRows<LeadRecord, Row>(toRow);
  return all.map((r) => upgrade(r)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function readLead(id: string): Promise<LeadRecord | null> {
  const r = await read<LeadRecord>(`lead-${id}`);
  return r && upgrade(r);
}

type Edit = (r: LeadRecord, save: (r: LeadRecord) => Promise<void>) => LeadRecord | null | Promise<LeadRecord | null>;
/** Changes a lead with nobody else changing it at the same time. `edit` gets the newest version and returns the new one, or null to leave it. */
export async function change(id: string, edit: Edit): Promise<LeadRecord | null> {
  const save = async (r: LeadRecord) => {
    if (!(await keep(r))) throw new Error("The lead couldn’t be saved");
  };
  const done = await inTurn(`lock-${id}`, async () => {
    const r = await readLead(id);
    const next = r && (await edit(r, save));
    if (!next) return r;
    const clean = tidy(next);
    await save(clean);
    return clean;
  });
  if (done === "busy") throw new Error("Someone else is changing this lead. Try again in a moment.");
  return done;
}
export const entry = (by: string, what: string): Entry => ({ at: new Date().toISOString(), by, what });

/** Saves a new lead once. `saved`: your webhook or email accepted it. `kept`: the booking page can read it. */
export async function createLead(lead: Lead, report: Report | null, problem?: string, id = newId(), addedBy?: string, type?: LeadType) {
  const record: LeadRecord = { id, ...(type === "ads" ? { type } : {}), createdAt: new Date().toISOString(), lead, report, problem, status: "no_booking", stage: "new", calls: [], history: addedBy ? [entry(addedBy, "Added by hand")] : [], addedBy };
  const [sent, kept] = await Promise.all([deliver(record, "created"), keep(record)]);
  if (sent.email) {
    record.email = sent.email;
    // So the team can see when an email didn't go out. The visitor may have booked in the meantime.
    if (kept) await change(id, (r) => ({ ...r, email: sent.email })).catch(() => null);
  }
  return { record, saved: sent.saved, kept };
}

/** Saves a hospital ads audit. The visitor doesn't wait for the emails. Null when it couldn't be saved. */
export async function createAdsLead(lead: Lead): Promise<LeadRecord | null> {
  const record: LeadRecord = { id: newId(), createdAt: new Date().toISOString(), type: "ads", lead, report: null, status: "no_booking", stage: "new", calls: [], history: [] };
  if (!(await keep(record))) return null;
  later(async () => {
    const { email } = await deliver(record, "created");
    if (email) await change(record.id, (r) => ({ ...r, email })).catch(() => null);
  });
  return record;
}
/** The same visitor sent the form again. The first ad they came from stays, unless there was none. */
export async function updateAdsLead(id: string, lead: Lead): Promise<LeadRecord | null> {
  let changed = false;
  const r = await change(id, (r) => {
    const cameBefore = ALL_AD_FIELDS.some((k) => r.lead[k]);
    const next: Lead = { ...lead, ...(cameBefore ? Object.fromEntries(ALL_AD_FIELDS.map((k) => [k, r.lead[k] ?? ""])) : {}) };
    changed = (Object.keys(next) as (keyof Lead)[]).some((k) => (next[k] ?? "") !== (r.lead[k] ?? ""));
    return changed ? { ...r, lead: next, history: [...r.history, entry("Visitor", "Sent the form again with changes")] } : null;
  });
  if (r && changed) later(() => deliver(r, "updated"));
  return r;
}

/** The visitor chose WhatsApp. This never undoes a booking, and is told once. */
export async function askedOnWhatsapp(id: string) {
  let first = false;
  const r = await change(id, (r) => {
    if (r.asked || r.status === "booked") return null;
    first = true;
    return { ...r, asked: true, history: [...r.history, entry("Visitor", "Asked on WhatsApp")] };
  });
  if (r && first) await deliver(r, "updated");
}
export const setPrice = async (record: LeadRecord, price: string) => !!(await change(record.id, (r) => ({ ...r, price: price || undefined })).catch(() => null));

/** The website's own address, for links in messages. */
export const siteUrl = () => process.env.SITE_URL?.replace(/\/+$/, "") || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
export const messageFor = (r: LeadRecord) =>
  typeOf(r) === "ads" ? `Hi ${r.lead.name}, this is Invictus Global Tech. Thank you for asking for the free ads audit for ${r.lead.hospital}.` : r.report ? toMessage(r.report) : r.problem ? `The automatic check couldn't finish: ${r.problem}. Please review this website by hand.` : "This person didn’t run the check.";
export const statusText = statusOf;

const DEFAULT_LEAD_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbxlmrSj4iQo-5xC-WUYZVIcB_-lDoLjboQXDU3JOfMlDs5y4ctbLV2lOLikL-W_0xX6/exec";

/** Tells every channel that is set up. `saved` is true only if at least one accepted it. */
export async function deliver(r: LeadRecord, event: "created" | "updated"): Promise<{ saved: boolean; email?: EmailResult }> {
  const { lead, report } = r;
  const inTest = process.env.NODE_ENV === "test" || Boolean(process.env.NODE_TEST_CONTEXT) || process.env.AUDIT_ALLOW_PRIVATE === "1" || process.execArgv.includes("--test") || /^http:\/\/127\.0\.0\.1:/.test(process.env.RESEND_API_URL ?? "");
  const webhookUrl = process.env.LEAD_WEBHOOK_URL ?? (inTest ? "" : DEFAULT_LEAD_WEBHOOK_URL);
  const hook = async () =>
    !!webhookUrl &&
    post(
      webhookUrl,
      {
        source: typeOf(r) === "ads" ? "hospital-ads-audit" : "website-audit", event, leadId: r.id, receivedAt: new Date().toISOString(),
        lead: { ...lead, booking_status: r.status, booking_time: r.booking?.start ?? "", note: r.note ?? "" },
        teamReport: `${siteUrl()}/team/${typeOf(r) === "ads" ? "lead" : "report"}/${r.id}`, suggestedMessage: messageFor(r), report,
      },
      process.env.LEAD_WEBHOOK_SECRET ? { authorization: `Bearer ${process.env.LEAD_WEBHOOK_SECRET}` } : {},
    );
  const [hooked, email] = await Promise.all([hook(), wanted(r, event)]);
  return { saved: hooked || !!email?.ok, email };
}

/** Calls have emails of their own, in lib/changes.ts. A lead you added yourself isn't news. */
const wanted = async (r: LeadRecord, event: "created" | "updated") =>
  emailReady() && !r.addedBy && (event === "created" || r.status === "asked_whatsapp") && (await panelSettings()).mail.lead ? emailLead(r, event) : undefined;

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
