"use client";
import Link from "next/link";
import { useState } from "react";
import { allCalls, blocked, HOW_NAMES, isDayOff, isOver, startsOn, TYPE_NAMES, typeOf, type Call, type Row } from "@/lib/crm";
import { addDays, clock, dayKey, dayName, hhmmOf, istTime, mondayOf, weekday } from "@/lib/times";
import { Btn, Ic, LeadLink, Round, Tag } from "./bits";
import { CallNotes } from "./CallNotes";
import { Kind, KindFilter, ofKind } from "./Kind";
import { usePanel } from "./state";
import { longDay } from "./Today";

const dayMonth = (day: string) => dayName(`${day}T06:00:00Z`).split(", ")[1];
const look = (c: Call, now: number) => (c.state === "missed" ? "p-miss" : c.state === "came" ? "p-done" : isOver(c, now) ? "p-ask" : "p-up");

export function Calls() {
  const { rows: every, kind, settings, now, open } = usePanel();
  const rows = ofKind(every, kind);
  const today = dayKey(new Date(now).toISOString());
  const all = allCalls(rows).filter(({ call }) => call.state !== "cancelled");
  const [week, setWeek] = useState(() => {
    // Late in the week, start with the week that has the next call.
    const next = all.find(({ call }) => call.state === "up" && !isOver(call, now));
    const start = mondayOf(today), then = next ? mondayOf(dayKey(next.call.start)) : start;
    return next ? then : weekday(today) === 0 || weekday(today) === 6 ? addDays(start, 7) : start;
  });
  const [view, setView] = useState<"week" | "list">("week");
  const inWeek = all.filter(({ call }) => dayKey(call.start) >= week && dayKey(call.start) < addDays(week, 7));
  const on = (day: string) => inWeek.filter(({ call }) => dayKey(call.start) === day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => weekday(d) !== 0 || settings.hours[0] || on(d).length);
  const count = inWeek.filter(({ call }) => call.state === "up").length;
  // Rows cover the call hours, and any call outside them.
  const half = (iso: string) => `${hhmmOf(iso).slice(0, 2)}:${hhmmOf(iso).slice(3) < "30" ? "00" : "30"}`;
  const marks = [...new Set([...days.flatMap((d) => startsOn(settings, d)), ...inWeek.map(({ call }) => half(call.start))])].sort();
  const untimed = rows.filter((r) => r.untimed && !r.lost && !r.spam);
  const goNew = (day: string, time?: string) => open({ k: "call", day, time });

  const line = ({ row, call: c }: { row: Row; call: Call }) => {
    const edit = () => open({ k: "call", lead: row.id, call: c.id });
    return (
      <div className="p-cr" key={c.id}>
        <div className="p-h">{clock(c.start)}</div>
        <div><LeadLink id={row.id} name={row.lead.hospital} /><p className="p-mu p-sm">{row.lead.name}, {HOW_NAMES[c.how]}, with {c.who}</p><Kind r={row} /></div>
        <div className="p-ac">{c.state === "up" && !isOver(c, now) ? <><Btn onClick={edit}>Change</Btn>{Date.parse(c.start) > now ? <Btn look="r" onClick={() => open({ k: "cancel", lead: row.id, call: c.id })}>Cancel</Btn> : null}</> : c.state === "up" ? <Btn look="k" onClick={edit}>Did they come?</Btn> : c.state === "missed" ? <><Tag look="miss" icon="warn">Didn’t come</Tag><Btn onClick={edit}>Book again</Btn></> : <><Tag look="booked" icon="ok">Call done</Tag><Btn onClick={edit}>Edit</Btn></>}</div>
        {c.tell || c.leftover || c.differs || c.mail?.some((m) => m.state === "failed") || row.failed ? <div style={{ gridColumn: "1/-1" }}><CallNotes r={row} c={c} /></div> : null}
      </div>
    );
  };
  return (
    <>
      <header className="p-hd"><div><small>{count} {count === 1 ? "call" : "calls"} in this week</small><h1>Calls</h1></div><Link className="p-b" href="/team/settings">Call hours</Link><Btn look="k" onClick={() => open({ k: "call" })}><Ic i="plus" s={19} />Add a call</Btn></header>
      <KindFilter />
      {untimed.length ? <div className="p-note p-fine"><span>Booked in Calendly’s own window. See the time in Calendly: {untimed.map((r, i) => <span key={r.id}>{i ? ", " : ""}<Link className="p-lnk" href={`/team/lead/${r.id}`} prefetch={false}>{r.lead.hospital}</Link></span>)}</span></div> : null}
      <div className="p-fl">
        <Round icon="back" label="Week before" onClick={() => setWeek(addDays(week, -7))} /><h2 style={{ whiteSpace: "nowrap" }}>{dayMonth(days[0])} to {dayMonth(days.at(-1)!)}</h2><Round icon="fwd" label="Week after" onClick={() => setWeek(addDays(week, 7))} />
        <span style={{ flex: 1 }} />
        {(["week", "list"] as const).map((v) => <button type="button" key={v} className={`p-ch p-only ${view === v ? "p-on" : ""}`} aria-pressed={view === v} onClick={() => setView(v)}>{v === "week" ? "Week" : "List"}</button>)}
      </div>
      {view === "week" ? (
        <div className="p-gridv">
          <div className="p-wk" style={{ "--days": days.length } as React.CSSProperties}>
            <div className="p-dh" />
            {days.map((d) => <div key={d} className={`p-dh ${d === today ? "p-td" : ""}`}><span className="p-mu p-sm">{dayName(`${d}T06:00:00Z`).slice(0, 3)}</span><b>{Number(d.slice(8))}</b>{settings.off.includes(d) ? <span className="p-mu p-sm">Day off</span> : null}</div>)}
            {marks.map((t, i) => [
              <div className="p-hr" key={t}>{t.endsWith("00") || i === 0 ? clock(istTime("2027-01-04", t)) : ""}</div>,
              ...days.map((d) => {
                const here = on(d).filter(({ call }) => half(call.start) === t);
                const why = blocked(settings, [], { start: istTime(d, t), who: "", now });
                return (
                  <div key={`${d}${t}`} className={`p-sl ${why ? "p-pa" : ""}`}>
                    {here.map(({ row, call: c }) => <button type="button" key={c.id} className={`p-ev ${look(c, now)} ${typeOf(row) === "ads" ? "p-ads" : ""}`} title={`${row.lead.hospital}, ${TYPE_NAMES[typeOf(row)]}, ${clock(c.start)}, ${c.who}`} aria-label={`${row.lead.hospital}, ${TYPE_NAMES[typeOf(row)]}, ${dayName(c.start)} at ${clock(c.start)}, with ${c.who}${c.state === "missed" ? ", didn’t come" : c.state === "came" ? ", call done" : ""}`} onClick={() => open({ k: "call", lead: row.id, call: c.id })}>{typeOf(row) === "ads" ? <small>Ads</small> : null}{row.lead.hospital}</button>)}
                    {!here.length && !why ? <button type="button" className="p-ad" aria-label={`Add a call on ${dayName(`${d}T06:00:00Z`)} at ${clock(istTime("2027-01-04", t))}`} onClick={() => goNew(d, t)}>+</button> : null}
                  </div>
                );
              }),
            ])}
          </div>
          <p className="p-mu p-sm" style={{ marginTop: 14 }}>Click a call to change it, or any free slot to add one.</p>
        </div>
      ) : null}
      <div className="p-dl p-listv" data-w={view === "week" ? "" : undefined}>
        {days.map((d) => (
          <section key={d}>
            <h2 className="p-dh2" style={{ fontSize: 16 }}>{d === today ? "Today, " : d === addDays(today, 1) ? "Tomorrow, " : ""}{d === today || d === addDays(today, 1) ? dayMonth(d) : longDay(d)}</h2>
            {on(d).map(line)}
            {on(d).length ? null : isDayOff(settings, d) ? <p className="p-mu" style={{ padding: "6px 0" }}>Day off</p> : d < today ? <p className="p-mu" style={{ padding: "6px 0" }}>No calls</p> : <button type="button" className="p-ch" style={{ width: "100%", borderRadius: 18, color: "#52635D" }} onClick={() => goNew(d)}><Ic i="plus" s={18} />No calls. Add one</button>}
          </section>
        ))}
      </div>
    </>
  );
}
