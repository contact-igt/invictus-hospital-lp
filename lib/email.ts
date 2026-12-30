// Emails sent through Resend. They go to the owner. Only `emailVisitor` writes to a client, about their hospital ads audit.
import { HOW_NAMES, nicePhone, sourceOf, statusOf, STAGE_NAMES, typeOf, TYPE_NAMES, type Call, type CallMail, type LeadType, type Need } from "./crm";
import { ALL_AD_FIELDS } from "./details";
import { ASK_BOOKING, EMAIL, PHONE } from "./hospital-ads";
import { industryName } from "./industries";
import { pace, pause } from "./later";
import { messageFor, siteUrl, type LeadRecord } from "./lead";
import { newId } from "./store";
import { clock, dayName, fullTime, shortTime } from "./times";
import { whatsappLink } from "./whatsapp";

export type EmailResult = { ok: boolean; why?: string };
/** Resend's shared sender works without setting up a domain, but only reaches the address of your own Resend account. */
const FROM = "Invictus Website Check <onboarding@resend.dev>";
const recipients = () => (process.env.LEAD_EMAIL_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const emailReady = () => !!process.env.RESEND_API_KEY && recipients().length > 0;

/** Writing to visitors needs an address on your own domain. Resend's shared sender can't reach them. */
export const visitorEmailReady = () => !!process.env.RESEND_API_KEY && !!process.env.LEAD_EMAIL_FROM;

type Mail = { subject: string; text: string; html?: string; reply_to?: string };
/** Tries up to 3 times. `key` stays the same for the same email, so Resend never sends it twice. */
async function send(mail: Mail, key = newId(), to?: string): Promise<EmailResult> {
  if (!(to ? visitorEmailReady() : emailReady())) return { ok: false, why: "Emails aren’t connected yet." };
  const body = JSON.stringify({ from: process.env.LEAD_EMAIL_FROM || FROM, to: to ? [to] : recipients(), ...mail });
  let why = "";
  for (let i = 0; i < 3; i++) {
    if (i) await pause(pace.retry[i - 1]);
    try {
      const res = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
        method: "POST", body, signal: AbortSignal.timeout(6_000),
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.RESEND_API_KEY}`, "idempotency-key": key },
      });
      if (res.ok) return { ok: true };
      const said = await res.json().catch(() => null);
      if (said?.name === "invalid_idempotent_request") return { ok: true }; // this email already went out earlier
      why = `Resend answered ${res.status}${said?.message ? `: ${String(said.message).slice(0, 200)}` : ""}`;
      if (res.status < 500 && res.status !== 429 && res.status !== 409) break; // trying again won't help
    } catch {
      why = "Resend didn’t answer.";
    }
  }
  console.error("Email failed.", why);
  return { ok: false, why };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type Line = [label: string, value: string, link?: string];
/** The same facts as plain text and as a simple page with one button. */
function layout(title: string, lines: Line[], button: { text: string; href: string }, more = ""): Pick<Mail, "text" | "html"> {
  const rows = lines.map(([k, v, href]) => `<tr><td style="padding:7px 18px 7px 0;color:#52635D;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:7px 0;font-weight:600">${href ? `<a href="${esc(href)}" style="color:#00573F">${esc(v)}</a>` : esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("");
  return {
    text: `${title}\n\n${lines.map(([k, v, href]) => `${k}: ${v}${href && !v.includes(href) ? ` (${href})` : ""}`).join("\n")}\n\n${button.text}: ${button.href}${more ? `\n\n${more}` : ""}`,
    html: `<div style="font:16px/1.5 Arial,sans-serif;color:#0B1F1A;max-width:560px"><h1 style="font-size:24px;margin:0 0 14px">${esc(title)}</h1><table style="border-collapse:collapse">${rows}</table><p style="margin:24px 0"><a href="${esc(button.href)}" style="background:#0B1F1A;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px;display:inline-block">${esc(button.text)}</a></p>${more ? `<p style="white-space:pre-line">${esc(more)}</p>` : ""}</div>`,
  };
}
const findingsOf = (r: LeadRecord) => {
  const all = r.report?.findings ?? [], fix = all.filter((f) => f.level === "fix");
  return (fix.length ? fix : all).slice(0, 3).map((f) => f.title);
};
/** Phone, website and the top problems, for a calendar event. */
export const messageLines = (r: LeadRecord) => [r.lead.phone && `Phone: ${nicePhone(r.lead.phone)}`, r.lead.website && `Website: ${r.lead.website}`, findingsOf(r).length > 0 && `Found on their website:\n${findingsOf(r).map((t) => `- ${t}`).join("\n")}`].filter(Boolean) as string[];

/** A call was booked, moved or cancelled. */
export function emailCall(r: LeadRecord, c: Call, m: CallMail): Promise<EmailResult> {
  const { lead } = r;
  const ads = typeOf(r) === "ads", call = ads ? "Ads audit call" : "Call";
  const title = m.kind === "booked" ? `${call} booked: ${lead.hospital}, ${shortTime(m.start)}` : m.kind === "moved" ? `${call} moved: ${lead.hospital}, now ${shortTime(m.start)}` : `${call} cancelled: ${lead.hospital}, ${shortTime(m.start)}`;
  const found = findingsOf(r);
  const lines: Line[] = [
    ...(m.kind === "moved" ? ([["Old time", `${fullTime(m.from ?? m.start)}`], ["New time", `${fullTime(m.start)} (India time)`]] as Line[]) : ([["When", `${fullTime(m.start)} (India time)`]] as Line[])),
    ...(m.kind === "cancelled" ? ([["Cancelled by", m.by], ["Reason", c.reason || "No reason given"]] as Line[]) : m.kind === "moved" ? ([["Moved by", m.by]] as Line[]) : []),
    ["How", HOW_NAMES[c.how]], ...(c.join && m.kind !== "cancelled" ? ([["Meeting link", c.join, c.join]] as Line[]) : []), ["Who takes it", c.who],
    ["Business", lead.hospital], ["Person", lead.name],
    ["Phone", nicePhone(lead.phone), `tel:${lead.phone}`], ["WhatsApp", "Open the chat", `https://wa.me/${lead.phone.replace(/\D/g, "")}`],
    ...(lead.email ? ([["Email", lead.email, `mailto:${lead.email}`]] as Line[]) : []), ...(lead.website ? ([["Website", lead.website, lead.website]] as Line[]) : []),
    ...(r.note ? ([["They asked", r.note]] as Line[]) : []), ...((ads ? [["Came from", sourceOf(r)]] : [["Found on their website", found.length ? found.join("\n") : r.report ? "No problems found" : "Not checked"]]) as Line[]),
  ];
  return send({ subject: title, ...layout(title, lines, { text: "Open this lead", href: `${siteUrl()}/team/lead/${r.id}` }), reply_to: lead.email || undefined }, `call-${m.key}`);
}
/** To the visitor, about their hospital ads audit. */
export function emailVisitor(r: LeadRecord, c: Call, m: CallMail): Promise<EmailResult> {
  const when = `${fullTime(m.start)} (India time)`;
  const words = {
    booked: { subject: `Your free ads audit: ${shortTime(m.start)}`, title: "Your free ads audit is booked" },
    moved: { subject: `Your free ads audit has moved: ${shortTime(m.start)}`, title: "Your free ads audit has moved" },
    cancelled: { subject: `Your free ads audit is cancelled: ${shortTime(m.start)}`, title: "Your free ads audit is cancelled" },
  }[m.kind];
  const lines: Line[] = m.kind === "cancelled" ? [["When it was", when]] : [
    ...(m.kind === "moved" && m.from ? ([["Old time", fullTime(m.from)]] as Line[]) : []),
    [m.kind === "moved" ? "New time" : "When", when], ["How", HOW_NAMES[c.how]], ...(c.join ? ([["Meeting link", c.join, c.join]] as Line[]) : []), ["You’ll meet", c.who],
  ];
  const help = `Questions? Reply to this email, call ${PHONE.text} or write to ${EMAIL}.`;
  const more = m.kind === "cancelled" ? `Would you like another time? Message us on WhatsApp and we’ll arrange it.\n\n${help}` : [
    "Before the call:", "- Join from a laptop, with your ad account open.", "- Keep last month’s ad spend and three totals ready: enquired, booked and walked in.", "- Please don’t send patient names, medical records or passwords. We only need totals.", "", help,
  ].join("\n");
  const button = c.join && m.kind !== "cancelled" ? { text: "Join the call", href: c.join } : { text: "Message us on WhatsApp", href: whatsappLink(ASK_BOOKING) };
  return send({ subject: words.subject, ...layout(words.title, lines, button, more), reply_to: recipients()[0] ?? EMAIL }, `call-${m.key}`, r.lead.email);
}
/** Someone booked in Calendly's own window and the time couldn't be read. */
export const emailUntimed = (r: LeadRecord) => {
  const title = `Call booked: ${r.lead.hospital}, see the time in Calendly`;
  return send({ subject: title, ...layout(title, [["Business", r.lead.hospital], ["Person", r.lead.name], ["Phone", nicePhone(r.lead.phone), `tel:${r.lead.phone}`]], { text: "Open this lead", href: `${siteUrl()}/team/lead/${r.id}` }) }, `untimed-${r.id}`);
};
export const emailBroken = () =>
  send({ subject: "Google Calendar is disconnected", ...layout("Google Calendar is disconnected", [["What this means", "New calls won’t appear in your Google Calendar until you connect it again. If you don’t use Calendly, visitors can’t pick a time until then either. No calls are lost."]], { text: "Connect again", href: `${siteUrl()}/team/settings` }) });
/** The morning list. `day` keeps it to one email a day. */
export function emailMorning(day: string, calls: { row: { id: string; lead: LeadRecord["lead"]; type?: LeadType }; call: Call }[], follow: Need[]): Promise<EmailResult> {
  const n = calls.length, f = follow.length;
  const label = (row: { type?: LeadType }) => (typeOf(row) === "ads" ? `${TYPE_NAMES.ads}: ` : "");
  const title = `Today: ${n} ${n === 1 ? "call" : "calls"}${f ? `, ${f} to follow up` : ""}`;
  const lines: Line[] = [
    ...calls.map(({ row, call }): Line => [clock(call.start), `${label(row)}${row.lead.hospital}, ${row.lead.name}. ${HOW_NAMES[call.how]}, with ${call.who}. ${nicePhone(row.lead.phone)}`, `${siteUrl()}/team/lead/${row.id}`]),
    ...follow.map(({ row }): Line => ["Follow up", `${label(row)}${row.lead.hospital}, ${row.lead.name}. ${nicePhone(row.lead.phone)}. ${STAGE_NAMES[row.stage]}`, `${siteUrl()}/team/lead/${row.id}`]),
  ];
  return send({ subject: title, ...layout(`${dayName(`${day}T06:00:00Z`)}`, lines, { text: "Open the panel", href: `${siteUrl()}/team` }) }, `morning-${day}`);
}

/** A new hospital ads audit, for the team. */
function emailAdsLead(r: LeadRecord, event: "created" | "updated"): Promise<EmailResult> {
  const { lead } = r;
  const title = event === "created" ? `New ads audit: ${lead.hospital}` : `Ads audit: ${lead.hospital}: ${statusOf(r)}`;
  const from = ALL_AD_FIELDS.filter((k) => lead[k]).map((k) => `${k}=${lead[k]}`).join(", ");
  const lines: Line[] = [
    ["Hospital", lead.hospital], ["Person", lead.name], ["Phone", nicePhone(lead.phone), `tel:${lead.phone}`], ["WhatsApp", "Open the chat", `https://wa.me/${lead.phone.replace(/\D/g, "")}`],
    ["Email", lead.email, `mailto:${lead.email}`], ...(lead.website ? ([["Website", lead.website, lead.website]] as Line[]) : []),
    ["Call", statusOf(r) === "Not booked" ? "No time picked yet" : statusOf(r)], ["Came from", sourceOf(r)], ...(from ? ([["Ad", from]] as Line[]) : []),
  ];
  return send({ subject: title, ...layout(title, lines, { text: "Open this lead", href: `${siteUrl()}/team/lead/${r.id}` }), reply_to: lead.email || undefined }, event === "created" ? `lead-${r.id}` : `asked-${r.id}`);
}
export function emailLead(r: LeadRecord, event: "created" | "updated"): Promise<EmailResult> {
  if (typeOf(r) === "ads") return emailAdsLead(r, event);
  const { lead, report } = r;
  const findings = report?.findings.map((f) => `[${f.level === "fix" ? "FIX" : "REVIEW"}] ${f.title}\n    ${f.detail}`).join("\n\n") ?? "";
  const ad = (["utm_source", "utm_campaign", "utm_content", "fbclid"] as const).filter((k) => lead[k]).map((k) => `${k}=${lead[k]}`).join(", ");
  const about = [
    `Name: ${lead.name}`, `Business: ${lead.hospital}`, `Industry: ${industryName(lead.industry, lead.industry_other)}`, `Email: ${lead.email}`,
    `WhatsApp: ${lead.phone} (https://wa.me/${lead.phone.replace(/\D/g, "")})`, `Website: ${lead.website}`,
    `Call: ${statusOf(r)}${r.booking ? " (Chennai time)" : ""}`, r.note && `They asked: ${r.note}`, ad && `Ad: ${ad}`,
    `Open this lead: ${siteUrl()}/team/lead/${r.id}`, `Slides for the call: ${siteUrl()}/team/report/${r.id}`,
  ].filter(Boolean).join("\n");
  return send({
    reply_to: lead.email,
    subject: event === "created" ? `New lead: ${lead.hospital}` : `${lead.hospital}: ${statusOf(r)}`,
    text: event === "created" ? `${about}\n\nMessage you can send:\n${messageFor(r)}\n\nFindings:\n${findings || "None"}` : `This updates a lead you already have.\n\n${about}`,
  }, event === "created" ? `lead-${r.id}` : `asked-${r.id}`);
}
export const emailTest = () => send({ subject: "Test from your website check", text: `Emails from your website panel are working. New leads and calls will arrive at this address.\n\nYour panel: ${siteUrl()}/team` });
