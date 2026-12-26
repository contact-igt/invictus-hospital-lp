// Emails about leads, sent through Resend.
import { industryName } from "./industries";
import { messageFor, siteUrl, statusText, type LeadRecord } from "./lead";
import { newId } from "./store";

export type EmailResult = { ok: boolean; why?: string };
/** Resend's shared sender works without setting up a domain, but only reaches the address of your own Resend account. */
const FROM = "Invictus Website Check <onboarding@resend.dev>";
const recipients = () => (process.env.LEAD_EMAIL_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const emailReady = () => !!process.env.RESEND_API_KEY && recipients().length > 0;

async function send(mail: { subject: string; text: string; reply_to?: string }): Promise<EmailResult> {
  if (!emailReady()) return { ok: false, why: "RESEND_API_KEY and LEAD_EMAIL_TO aren’t set yet." };
  const body = JSON.stringify({ from: process.env.LEAD_EMAIL_FROM || FROM, to: recipients(), ...mail });
  const key = newId(); // lets the second try below never become a second email
  let why = "";
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
        method: "POST", body, signal: AbortSignal.timeout(6_000),
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.RESEND_API_KEY}`, "idempotency-key": key },
      });
      if (res.ok) return { ok: true };
      const said = await res.json().catch(() => null);
      why = `Resend answered ${res.status}${said?.message ? `: ${String(said.message).slice(0, 200)}` : ""}`;
      if (res.status < 500 && res.status !== 429) break; // trying again won't help
    } catch {
      why = "Resend didn’t answer.";
    }
  }
  console.error("Email failed.", why);
  return { ok: false, why };
}

export function emailLead(r: LeadRecord, event: "created" | "updated"): Promise<EmailResult> {
  const { lead, report } = r;
  const findings = report?.findings.map((f) => `[${f.level === "fix" ? "FIX" : "REVIEW"}] ${f.title}\n    ${f.detail}`).join("\n\n") ?? "";
  const ad = (["utm_source", "utm_campaign", "utm_content", "fbclid"] as const).filter((k) => lead[k]).map((k) => `${k}=${lead[k]}`).join(", ");
  const about = [
    `Name: ${lead.name}`, `Business: ${lead.hospital}`, `Industry: ${industryName(lead.industry, lead.industry_other)}`, `Email: ${lead.email}`,
    `WhatsApp: ${lead.phone} (https://wa.me/${lead.phone.replace(/\D/g, "")})`, `Website: ${lead.website}`,
    `Call: ${statusText(r)}${r.booking ? " (Chennai time)" : ""}`, r.note && `They asked: ${r.note}`, ad && `Ad: ${ad}`,
    `Open this lead: ${siteUrl()}/team/lead/${r.id}`, `Slides for the call: ${siteUrl()}/team/report/${r.id}`,
  ].filter(Boolean).join("\n");
  return send({
    reply_to: lead.email,
    subject: event === "created" ? `New lead: ${lead.hospital}` : `${lead.hospital}: ${statusText(r)}`,
    text: event === "created" ? `${about}\n\nMessage you can send:\n${messageFor(r)}\n\nFindings:\n${findings || "None"}` : `This updates a lead you already have.\n\n${about}`,
  });
}
export const emailTest = () => send({ subject: "Test from your website check", text: `Lead emails are working. New leads will arrive at this address.\n\nYour panel: ${siteUrl()}/team` });
