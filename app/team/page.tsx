import type { Metadata } from "next";
import { Columns, LeadTable, Panel, Rows } from "@/components/Panel";
import { TestEmail } from "@/components/PanelParts";
import { calendlyReady } from "@/lib/calendly";
import { emailReady } from "@/lib/email";
import { calls, freshRows, numbers, RANGES } from "@/lib/panel";
import { storeKind } from "@/lib/store";
import { teamOnly } from "@/lib/team-session";
import { fullTime } from "@/lib/times";
import "./admin.css";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await teamOnly("/team");
  const asked = Number((await searchParams).days);
  const days = RANGES.find((d) => d === asked) ?? 30;
  const { rows } = await freshRows();
  const n = numbers(rows, days);
  const next = calls(rows).upcoming;
  const failed = rows.filter((r) => r.email && !r.email.ok).length;
  const setup: [string, boolean, string][] = [
    ["New-lead emails", emailReady(), emailReady() ? `To ${process.env.LEAD_EMAIL_TO}` : "Set RESEND_API_KEY and LEAD_EMAIL_TO"],
    ["Calendly booking", calendlyReady(), calendlyReady() ? "Connected" : "Set CALENDLY_TOKEN and CALENDLY_EVENT_TYPE"],
    ["Saved leads", storeKind() !== "none", storeKind() === "database" ? "In your database, for 90 days" : storeKind() === "folder" ? "In a folder on this computer, for 90 days" : "Add Upstash Redis in Vercel"],
  ];
  return (
    <Panel at="/team" title="Dashboard" tools={<nav className="ad-range" aria-label="Time range">{RANGES.map((d) => <a key={d} href={`/team?days=${d}`} aria-current={d === days ? "true" : undefined}>{d} days</a>)}</nav>}>
      <div className="ad-stats">
        <div><p>Leads</p><b>{n.leads}</b><small>{n.today} today</small></div>
        <div><p>Calls booked</p><b>{n.booked}</b><small>{next.length} still to come</small></div>
        <div><p>Leads that booked</p><b>{n.rate === null ? "–" : `${n.rate}%`}</b><small>Last {days} days</small></div>
        <div><p>Asked on WhatsApp</p><b>{n.whatsapp}</b><small>Instead of booking</small></div>
      </div>
      <div className="ad-grid">
        <section className="ad-card wide"><h2>{n.weekly ? "Leads each week" : "Leads each day"}</h2><Columns data={n.time} unit={n.weekly ? "Week" : "Day"} /></section>
        <section className="ad-card">
          <h2>Next calls</h2>
          {next.length ? <ul className="ad-next">{next.slice(0, 5).map((r) => <li key={r.id}><a href={`/team/lead/${r.id}`}>{r.lead.hospital}</a><span>{fullTime(r.booking!.start)}</span></li>)}</ul> : <p className="ad-empty">No calls booked yet.</p>}
          {next.length > 5 ? <a className="ad-more" href="/team/appointments">All {next.length} calls</a> : null}
        </section>
        <section className="ad-card"><h2>Industries</h2><Rows data={n.industries} empty="No leads in this time." /></section>
        <section className="ad-card"><h2>Where leads came from</h2><Rows data={n.sources} empty="No leads in this time." /></section>
        <section className="ad-card"><h2>Most common problems</h2><Rows data={n.problems} empty="No websites checked in this time." /></section>
      </div>
      <section className="ad-card">
        <div className="ad-head"><h2>Newest leads</h2><a className="ad-more" href="/team/leads">All leads</a></div>
        {rows.length ? <LeadTable rows={rows.slice(0, 8)} /> : <p className="ad-empty">No leads yet. They appear here as soon as someone runs a check.</p>}
      </section>
      <section className="ad-card">
        <h2>Setup</h2>
        <ul className="ad-setup">{setup.map(([name, on, note]) => <li key={name}><span className={`ad-badge ${on ? "good" : "bad"}`}>{on ? "On" : "Not set up"}</span><b>{name}</b><span>{note}</span></li>)}</ul>
        {failed ? <p className="ad-warn">{failed} new-lead {failed === 1 ? "email" : "emails"} didn’t go out. Open the lead to see why.</p> : null}
        <TestEmail />
      </section>
    </Panel>
  );
}
