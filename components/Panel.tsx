import Image from "next/image";
import { signOut } from "@/app/team/actions";
import type { LeadRecord, LeadRow } from "@/lib/lead";
import { statusText } from "@/lib/lead";
import type { Bar } from "@/lib/panel";
import { storeKind } from "@/lib/store";
import { fullTime } from "@/lib/times";
import { KeepFresh } from "./PanelParts";

const TABS = [["/team", "Dashboard"], ["/team/leads", "Leads"], ["/team/appointments", "Appointments"]];

export function Panel({ at, title, children, tools }: { at: string; title: string; children: React.ReactNode; tools?: React.ReactNode }) {
  return (
    <div className="admin">
      <KeepFresh />
      <header className="ad-top">
        <Image src="/images/logo_light.png" alt="Invictus Global Tech" width={132} height={44} loading="eager" />
        <nav aria-label="Admin">{TABS.map(([href, name]) => <a key={href} href={href} aria-current={href === at ? "page" : undefined}>{name}</a>)}</nav>
        <form action={signOut}><button className="ad-out">Sign out</button></form>
      </header>
      <main className="ad-main">
        <div className="ad-title"><h1>{title}</h1>{tools}</div>
        {storeKind() === "none" ? <p className="ad-warn">Leads can’t be kept here yet. Add Upstash Redis to this project in Vercel.</p> : null}
        {children}
      </main>
    </div>
  );
}

export function Badge({ r }: { r: Pick<LeadRecord, "status" | "booking" | "cancelled"> }) {
  const look = r.status === "booked" ? "good" : r.cancelled ? "bad" : r.status === "asked_whatsapp" ? "mid" : "";
  return <span className={`ad-badge ${look}`}>{r.status === "booked" ? "Booked" : statusText(r)}</span>;
}
const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
export const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

export function LeadTable({ rows }: { rows: LeadRow[] }) {
  return (
    <div className="ad-scroll">
      <table className="ad-table">
        <thead><tr><th>Business</th><th>Contact</th><th>Website</th><th>Found</th><th>Status</th><th>Came in</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><a href={`/team/lead/${r.id}`}>{r.lead.hospital}</a><small>{r.lead.name}</small></td>
              <td><a href={wa(r.lead.phone)} target="_blank" rel="noopener">{r.lead.phone}</a><small>{r.lead.email}</small></td>
              <td>{host(r.lead.website)}</td>
              <td>{r.checked ? <>{r.fix} to fix<small>{r.review} to review</small></> : "Not read"}</td>
              <td><Badge r={r} />{r.booking ? <small>{fullTime(r.booking.start)}</small> : null}{r.email && !r.email.ok ? <small className="ad-red">Email not sent</small> : null}</td>
              <td>{fullTime(r.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One column per day or week. Hover for the number; the table under it has them all. */
export function Columns({ data, unit }: { data: Bar[]; unit: string }) {
  const top = Math.max(4, ...data.map((d) => d.value));
  const max = Math.ceil(top / 4) * 4;
  const marks = [0, Math.floor((data.length - 1) / 2), data.length - 1];
  return (
    <>
      <div className="ad-plot" aria-hidden="true">
        {[max, max / 2, 0].map((n) => <div key={n} className="ad-line" style={{ bottom: `${(100 * n) / max}%` }}><span>{n}</span></div>)}
        <div className="ad-cols">
          {data.map((d, i) => (
            <div key={d.label} className={`ad-col ${i > data.length / 2 ? "left" : ""}`}>
              <i style={{ height: `${(100 * d.value) / max}%` }} />
              <span className="ad-tip"><b>{d.value}</b> {d.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="ad-axis" aria-hidden="true">{marks.map((m) => <span key={m}>{data[m].label}</span>)}</div>
      <details className="ad-data"><summary>Show as a table</summary>
        <table className="ad-table"><thead><tr><th>{unit}</th><th>Leads</th></tr></thead><tbody>{data.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.value}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}

export function Rows({ data, empty }: { data: Bar[]; empty: string }) {
  if (!data.length) return <p className="ad-empty">{empty}</p>;
  const max = Math.max(...data.map((d) => d.value));
  return <ul className="ad-rows">{data.map((d) => <li key={d.label}><span>{d.label}</span><i><b style={{ width: `${(100 * d.value) / max}%` }} /></i><strong>{d.value}</strong></li>)}</ul>;
}
