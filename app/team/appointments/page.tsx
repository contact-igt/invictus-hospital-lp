import type { Metadata } from "next";
import { Panel, wa } from "@/components/Panel";
import type { LeadRow } from "@/lib/lead";
import { calls, freshRows } from "@/lib/panel";
import { teamOnly } from "@/lib/team-session";
import { clock, dayKey, dayName, fullTime } from "@/lib/times";
import "../admin.css";

export const metadata: Metadata = { title: "Appointments", robots: { index: false } };

function Call({ r, when }: { r: LeadRow; when: string }) {
  return (
    <li className="ad-call">
      <b>{when}</b>
      <div><a href={`/team/lead/${r.id}`}>{r.lead.hospital}</a><span>{r.lead.name}, {r.lead.phone}</span>{r.note ? <span>They asked: {r.note}</span> : null}</div>
      <div className="ad-acts">
        <a className="ad-btn" href={`/team/report/${r.id}`}>Slides</a>
        <a className="ad-btn soft" href={wa(r.lead.phone)} target="_blank" rel="noopener">WhatsApp</a>
      </div>
    </li>
  );
}

export default async function Page() {
  await teamOnly("/team/appointments");
  const { rows, stale } = await freshRows();
  const c = calls(rows);
  const today = dayKey(new Date().toISOString());
  const days = [...new Set(c.upcoming.map((r) => dayKey(r.booking!.start)))];
  return (
    <Panel at="/team/appointments" title="Appointments">
      {stale ? <p className="ad-warn">Calendly didn’t answer, so a call that was just moved or cancelled may still show its old time.</p> : null}
      <section className="ad-card">
        <h2>Coming up</h2>
        {days.length ? days.map((d) => (
          <div key={d}>
            <h3>{d === today ? "Today, " : ""}{dayName(`${d}T06:00:00Z`)}</h3>
            <ul>{c.upcoming.filter((r) => dayKey(r.booking!.start) === d).map((r) => <Call key={r.id} r={r} when={clock(r.booking!.start)} />)}</ul>
          </div>
        )) : <p className="ad-empty">No calls coming up.</p>}
        <p className="ad-note">Chennai time. Only calls booked through this website appear here.</p>
      </section>
      {c.untimed.length ? <section className="ad-card"><h2>See the time in Calendly</h2><ul>{c.untimed.map((r) => <Call key={r.id} r={r} when="Booked" />)}</ul></section> : null}
      {c.past.length ? <section className="ad-card"><h2>Past calls</h2><ul>{c.past.map((r) => <Call key={r.id} r={r} when={fullTime(r.booking!.start)} />)}</ul></section> : null}
      {c.cancelled.length ? <section className="ad-card"><h2>Cancelled</h2><ul>{c.cancelled.map((r) => <Call key={r.id} r={r} when={fullTime(r.cancelled!)} />)}</ul></section> : null}
    </Panel>
  );
}
