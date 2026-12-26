"use client";
import { useState } from "react";
import { money, RANGES, results, type Bar } from "@/lib/crm";
import { dayName } from "@/lib/times";
import { usePanel } from "./state";

const dayMonth = (day: string, year = false) => `${dayName(`${day}T06:00:00Z`).split(", ")[1]}${year ? ` ${day.slice(0, 4)}` : ""}`;
function Bars({ title, data }: { title: string; data: Bar[] }) {
  const most = data[0]?.value || 1;
  return <section className="p-cd"><h2 style={{ marginBottom: 10 }}>{title}</h2>{data.map((d) => <div className="p-hb" key={d.label}><span>{d.label}</span><b>{d.value}</b><div style={{ width: `${(d.value / most) * 100}%` }} /></div>)}{data.length ? null : <p className="p-mu">Nothing in this time.</p>}</section>;
}
export function Results() {
  const { rows, now } = usePanel();
  const [days, setDays] = useState<number>(30);
  const r = results(rows, days, now);
  const years = r.from.slice(0, 4) !== r.today.slice(0, 4);
  const { unit } = r, most = Math.max(...r.time.map((t) => t.value)), top = Math.max(1, most);
  return (
    <>
      <header className="p-hd"><div><small>{dayMonth(r.from, years)} to {dayMonth(r.today, years)}</small><h1>Results</h1></div><div className="p-op" style={{ gap: 6 }} role="group" aria-label="Time">{RANGES.map((d) => <button type="button" key={d} className={`p-ch ${d === days ? "p-on" : ""}`} aria-pressed={d === days} onClick={() => setDays(d)}>{d ? `${d} days` : "All time"}</button>)}</div></header>
      <div className="p-rs">
        <div><span>Leads</span><b>{r.leads}</b><span className="p-mu p-sm">came in</span></div>
        <div><span>Booked a call</span><b>{r.calls}</b><span className="p-mu p-sm">{r.leads ? Math.round((r.calls / r.leads) * 100) : 0}% of leads</span></div>
        <div><span>Became clients</span><b>{r.clients}</b><span className="p-mu p-sm">after the call</span></div>
        <div><span>Won so far</span><b>{money(r.won)}</b><span className="p-mu p-sm">total of won deals</span></div>
      </div>
      <section className="p-cd">
        <h2>Leads each {unit}</h2>
        {r.leads ? (
          <>
            <div className="p-bars">{r.time.map((t) => <button type="button" key={t.day} aria-label={`${t.label}${years ? ` ${t.day.slice(0, 4)}` : ""}: ${t.value} ${t.value === 1 ? "lead" : "leads"}`}><i style={{ height: `${(t.value / top) * 100}%` }} /><span>{t.label}{years ? ` ${t.day.slice(0, 4)}` : ""}: {t.value}</span></button>)}</div>
            <div className="p-mu p-sm" style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}><span>{dayMonth(r.time[0].day, years)}</span><span>Most in {unit === "4 weeks" ? unit : `a ${unit}`}: {most}</span><span>{dayMonth(r.today, years)}</span></div>
          </>
        ) : <p className="p-mu" style={{ marginTop: 8 }}>No leads in this time.</p>}
      </section>
      <section className="p-cd" style={{ marginTop: 20 }}>
        <h2>Which ads bring clients</h2>
        {r.ads.length ? <div className="p-tw"><table className="p-at"><thead><tr><th>Ad</th><th>Leads</th><th>Calls</th><th>Clients</th><th>Won</th></tr></thead><tbody>{r.ads.map((a) => <tr key={a.ad}><td>{a.ad}</td><td>{a.leads}</td><td>{a.calls}</td><td>{a.clients}</td><td>{money(a.won)}</td></tr>)}</tbody></table></div> : <p className="p-mu" style={{ marginTop: 8 }}>No leads in this time.</p>}
      </section>
      <div className="p-two"><Bars title="Industries" data={r.industries} /><Bars title="Where they came from" data={r.sources} /></div>
      <div style={{ marginTop: 20 }}><Bars title="Most common website problems" data={r.problems} /></div>
    </>
  );
}
