"use client";
import Link from "next/link";
import { comingUp, daysAgo, hasBooked, HOW_NAMES, mainProblem, queue, typeOf, waLink, type Call, type Need, type Row } from "@/lib/crm";
import { addDays, clock, dayKey, dayName } from "@/lib/times";
import { Btn, Empty, Ic, LeadLink, Round, Tag } from "./bits";
import { nearDay } from "./Drawers";
import { Kind, KindFilter, ofKind } from "./Kind";
import { firstMessage } from "./message";
import { usePanel } from "./state";

const NUM = ["No one", "One person", "Two people", "Three people", "Four people", "Five people", "Six people", "Seven people", "Eight people", "Nine people"];
export const ago = (iso: string, now: number) => {
  const n = daysAgo(iso, now);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
};
const LONG: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
export const longDay = (day: string) => dayName(`${day}T06:00:00Z`).replace(/^\w+/, (d) => LONG[d]);
const dayMonth = (iso: string) => dayName(iso).replace(/(\d+ \w{3})\w*$/, "$1");

function Reason({ n, now }: { n: Need; now: number }) {
  const today = dayKey(new Date(now).toISOString());
  if (n.kind === "missed") return <><Tag look="miss" icon="warn">Missed the call</Tag><span className="p-mu p-sm">{dayName(n.call!.start)}, {clock(n.call!.start)}</span></>;
  if (n.kind === "follow") return <><Tag icon="clock">{n.row.follow === today ? "Follow up today" : "Follow up"}</Tag>{n.row.follow === today ? null : <span className="p-mu p-sm">since {dayName(`${n.row.follow}T06:00:00Z`)}</span>}</>;
  if (n.kind === "asked") return <><Tag look="wa" icon="chat">Asked on WhatsApp</Tag><span className="p-mu p-sm">{ago(n.row.createdAt, now)}</span></>;
  return <><Tag icon="clock">New lead</Tag><span className="p-mu p-sm">came in {ago(n.row.createdAt, now)}</span></>;
}
/** Opens the call itself: Google Meet, the phone or WhatsApp. */
export function Join({ r, c, look }: { r: Row; c: Call; look: string }) {
  if (c.how === "phone") return <a className={`p-b ${look}`} href={`tel:${r.lead.phone}`}>Call them</a>;
  if (c.how === "whatsapp") return <a className={`p-b ${look}`} href={waLink(r.lead.phone)} target="_blank" rel="noopener">Open WhatsApp</a>;
  return c.join ? <a className={`p-b ${look}`} href={c.join} target="_blank" rel="noopener">Join the call</a> : <button type="button" className="p-b p-w" disabled title={c.calendly ? "The link is in Calendly’s email" : "Connect Google Calendar to get a link"}>No link yet</button>;
}

export function Today() {
  const { rows: all, kind, now, me, settings, open, make, say, drafts } = usePanel();
  const rows = ofKind(all, kind);
  const today = dayKey(new Date(now).toISOString());
  const q = queue(rows, now), next = comingUp(rows, now), first = next[0];
  const month = rows.filter((r) => !r.spam && dayKey(r.createdAt) > addDays(today, -30));
  const booked = month.filter(hasBooked).length, asked = month.filter((r) => r.asked && !hasBooked(r)).length, neither = month.length - booked - asked;
  const parts: [number, string, string][] = [[booked, "#007A58", "booked a call"], [asked, "#E5A21A", "asked on WhatsApp"], [neither, "#A9B8B2", "did neither yet"]];
  const done = async (r: Row) => {
    const got = await make(r.id, { do: "contacted" }, `${r.lead.hospital} marked as contacted`);
    if (!got.ok) say({ text: got.error!, bad: true });
  };
  return (
    <>
      <header className="p-hd"><div><small>{longDay(today)}</small><h1>{NUM[q.length] ?? `${q.length} people`} to <em>call back.</em></h1></div><Btn look="k" onClick={() => open({ k: "call" })}><Ic i="plus" s={19} />Add a call</Btn></header>
      <KindFilter />
      <div className="p-today">
        <div className="p-lt">
          <section className="p-cd p-q">
            <div className="p-qh"><h2>Call these first</h2></div>
            {q.slice(0, 8).map((n) => {
              const { lead, id } = n.row;
              return (
                <div className="p-qr" key={id}>
                  <div><LeadLink id={id} name={lead.hospital} /><p>{mainProblem(n.row)}</p><div className="p-wy"><Kind r={n.row} /><Reason n={n} now={now} /></div></div>
                  <div className="p-ac">
                    <a className="p-b p-g" href={waLink(lead.phone, drafts[`m-${id}`] ?? firstMessage(n.row, me, settings, now))} target="_blank" rel="noopener"><Ic i="chat" s={19} />WhatsApp</a>
                    <a className="p-ib" href={`tel:${lead.phone}`} aria-label={`Call ${lead.hospital}`} title="Call"><Ic i="call" s={20} /></a>
                    <Round icon="cal" label={`Book a call with ${lead.hospital}`} title="Book a call" onClick={() => open({ k: "call", lead: id, call: n.call?.id })} />
                    <Round icon="ok" label={`Mark ${lead.hospital} as contacted`} title="Mark as contacted" onClick={() => done(n.row)} />
                  </div>
                </div>
              );
            })}
            {q.length ? null : <Empty>{all.length ? "All done. New leads will show up here." : "No leads yet. They show up here as soon as someone checks their website or asks for an ads audit."}</Empty>}
            {q.length > 8 ? <p className="p-mu" style={{ padding: "16px 0", borderTop: "1px solid var(--ln)" }}>And {q.length - 8} more after these.</p> : null}
          </section>
          <section className="p-cd" style={{ marginTop: 20 }}>
            <div className="p-tl"><h2>{month.length} {month.length === 1 ? "lead" : "leads"} in the last 30 days</h2><Link className="p-lnk" href="/team/results">See results</Link></div>
            {month.length ? (
              <>
                <div className="p-seg" role="img" aria-label={parts.map(([n, , t]) => `${n} ${t}`).join(", ")}>{parts.filter(([n]) => n).map(([n, color]) => <div key={color} style={{ flex: n, background: color }} />)}</div>
                <div className="p-lg">{parts.map(([n, color, t]) => <p key={t}><i style={{ background: color }} /><b>{n}</b><span>{t}</span></p>)}</div>
              </>
            ) : <p className="p-mu">Nothing to show yet.</p>}
          </section>
        </div>
        <div className="p-rt">
          {first ? (
            <section className="p-nx">
              <div className="p-ci" aria-hidden="true"><i /><b>{dayMonth(first.call.start).split(" ")[1]}</b><span>{dayMonth(first.call.start).split(" ")[2]}</span></div>
              <p className="p-x">{Date.parse(first.call.start) <= now ? "Happening now" : "Next call"}</p>
              <p>{nearDay(dayKey(first.call.start), now)}</p>
              <p className="p-t">{clock(first.call.start)}</p>
              <h2>{first.row.lead.hospital}</h2><p style={{ margin: "6px 0" }}><Kind r={first.row} /></p>
              <p className="p-x">{first.row.lead.name}, {HOW_NAMES[first.call.how]}, with {first.call.who}</p>
              <div className="p-ro"><Join r={first.row} c={first.call} look="p-m" />{typeOf(first.row) === "ads" ? null : <a className="p-b p-w" href={`/team/report/${first.row.id}`}>Open slides</a>}</div>
              <div className="p-ro" style={{ marginTop: 10 }}><Btn look="w" onClick={() => open({ k: "call", lead: first.row.id, call: first.call.id })}>Change time</Btn><Link className="p-b p-w" href={`/team/lead/${first.row.id}`} prefetch={false}>See the lead</Link></div>
            </section>
          ) : <section className="p-nx"><p className="p-x">Next call</p><h2 style={{ margin: "6px 0 18px" }}>No calls coming up</h2><Btn look="w" onClick={() => open({ k: "call" })}>Add a call</Btn></section>}
          <section className="p-cd" style={{ marginTop: 20 }}>
            <div className="p-tl"><h2>After that</h2><Link className="p-lnk" href="/team/calls">All calls</Link></div>
            {next.slice(1, 5).map(({ row, call }) => (
              <div className="p-up" key={call.id}><div><b>{clock(call.start)}</b><p className="p-mu p-sm">{dayMonth(call.start)}</p></div><div><b>{row.lead.hospital}</b><p className="p-mu p-sm">{HOW_NAMES[call.how]}</p><Kind r={row} /></div><Round icon="cal" size={19} label={`Change the call with ${row.lead.hospital}`} title="Change" onClick={() => open({ k: "call", lead: row.id, call: call.id })} /></div>
            ))}
            {next.length > 1 ? null : <p className="p-mu" style={{ padding: "8px 0" }}>Nothing more booked.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
