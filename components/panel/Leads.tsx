"use client";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cameIn, FILTERS, find, yearsOf, HOW_NAMES, hostOf, isOver, liveCall, mainProblem, nicePhone, problemsOf, sheet, sourceOf, adOf, STAGE_NAMES, STAGES, stateOf, waLink, type Row, type Stage } from "@/lib/crm";
import { INDUSTRIES } from "@/lib/industries";
import { addDays, clock, dayKey, dayName, shortTime } from "@/lib/times";
import { Btn, Ic, State } from "./bits";
import { CallNotes } from "./CallNotes";
import { nearDay } from "./Drawers";
import { firstMessage } from "./message";
import { usePanel } from "./state";
import { ago, Join } from "./Today";

const wide = () => matchMedia("(min-width:1181px)").matches;
const PAGE = 100;
export function Leads() {
  const { rows, now, open, list, setList } = usePanel();
  const path = usePathname();
  const id = path.match(/^\/team\/lead\/([\w-]+)$/)?.[1];
  const inTime = cameIn(rows, list.time, now);
  const found = find(inTime, list.text, list.filter);
  // A long archive opens a part at a time, so the page stays quick.
  const [most, setMost] = useState(PAGE);
  const one = id ? rows.find((r) => r.id === id) : found[0];
  // On a phone the list keeps its place while a lead is open.
  const place = useRef(0), fromList = useRef(false);
  useLayoutEffect(() => {
    if (wide()) return;
    scrollTo({ top: id ? 0 : place.current, behavior: "instant" });
  }, [id]);
  const pick = (r: Row) => {
    place.current = scrollY;
    fromList.current = true;
    history.pushState(null, "", `/team/lead/${r.id}`);
  };
  const back = () => (fromList.current ? history.back() : history.pushState(null, "", "/team/leads"));
  /** A new filter opens the first lead it finds. */
  const narrow = (more: Partial<typeof list>) => {
    setList({ ...list, ...more });
    setMost(PAGE);
    if (id) history.replaceState(null, "", "/team/leads");
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([sheet(found, now)], { type: "text/csv;charset=utf-8" }));
    a.download = `invictus-leads-${dayKey(new Date(now).toISOString())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  return (
    <>
      <header className={`p-hd ${id ? "p-hid" : ""}`}><div><small>{rows.length} {rows.length === 1 ? "lead" : "leads"} saved</small><h1>Leads</h1></div><Btn disabled={!found.length} onClick={download}>Download list</Btn><Btn look="k" onClick={() => open({ k: "add" })}><Ic i="plus" s={19} />Add a lead</Btn></header>
      <div className={`p-fs ${id ? "p-hid" : ""}`}>
        <label className="p-sr"><Ic i="find" s={20} /><input className="p-in" type="search" aria-label="Search leads" placeholder="Search" value={list.text} onChange={(e) => setList({ ...list, text: e.target.value })} /></label>
        <div className="p-fl" role="group" aria-label="Show">{Object.keys(FILTERS).map((f) => <button type="button" key={f} className={`p-ch ${list.filter === f ? "p-on" : ""}`} aria-pressed={list.filter === f} onClick={() => narrow({ filter: f })}>{f}<b>{inTime.filter(FILTERS[f]).length}</b></button>)}</div>
        <select className="p-in p-when" aria-label="When they came in" value={list.time} onChange={(e) => narrow({ time: e.target.value })}>
          <option value="">Any time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>{yearsOf(rows).map((y) => <option key={y} value={y}>Came in {y}</option>)}
        </select>
      </div>
      <div className={`p-lv ${id ? "p-op1" : ""}`}>
        <div className="p-cd p-li">
          {found.slice(0, most).map((r) => <button type="button" key={r.id} className={`p-lr ${one?.id === r.id ? "p-on" : ""}`} aria-current={one?.id === r.id || undefined} onClick={() => pick(r)}><b>{r.lead.hospital}</b><State s={stateOf(r, now)} /><span className="p-mu p-sm">{mainProblem(r)}</span><span className="p-mu p-sm" style={{ textAlign: "right" }}>{ago(r.createdAt, now)}</span></button>)}
          {found.length > most ? <Btn style={{ margin: "14px 18px" }} onClick={() => setMost(most + PAGE)}>Show more ({found.length - most})</Btn> : null}
          {found.length ? null : <p style={{ padding: 26 }}>{rows.length ? "No leads match. Try another filter." : "No leads yet. They show up here as soon as someone checks their website."}</p>}
        </div>
        {one ? <Lead key={one.id} r={one} back={back} /> : id ? <div className="p-cd p-dt"><section><Btn className="p-bk" onClick={back}><Ic i="back" s={18} />All leads</Btn><p style={{ marginTop: 12 }}>We couldn’t find this lead.</p></section></div> : null}
      </div>
    </>
  );
}

function Lead({ r, back }: { r: Row; back: () => void }) {
  const { now, me, settings, open, make, say, send, drafts, draft } = usePanel();
  const { lead } = r;
  const live = liveCall(r), up = live && !isOver(live, now) ? live : undefined;
  const past = r.calls.filter((c) => c.state !== "cancelled" && c !== up).sort((a, b) => b.start.localeCompare(a.start))[0];
  const shown = up ?? past;
  const message = drafts[`m-${r.id}`] ?? firstMessage(r, me, settings, now);
  const today = dayKey(new Date(now).toISOString());
  const run = async (...a: Parameters<typeof make>) => {
    const got = await make(...a);
    if (!got.ok) say({ text: got.error ?? "That wasn’t saved.", bad: true });
  };
  const stage = (s: Stage) => {
    if (s === "won") return open({ k: "won", lead: r.id });
    if (s === r.stage) return;
    if (s === "booked" && !up && !r.untimed && !r.calls.some((c) => c.state === "came")) return open({ k: "call", lead: r.id, call: past?.id });
    if ((s === "new" || s === "contacted") && up) return open({ k: "cancel", lead: r.id, call: up.id });
    void run(r.id, { do: "stage", stage: s }, `${lead.hospital}: ${STAGE_NAMES[s]}`);
  };
  const found = problemsOf(r), rest = r.fix + r.review - (r.found ?? []).length;
  const history = [...r.history].reverse();
  return (
    <div className="p-cd p-dt">
      <section>
        <Btn className="p-bk" style={{ marginBottom: 16 }} onClick={back}><Ic i="back" s={18} />All leads</Btn>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}><div style={{ flex: 1, minWidth: 0 }}><h2 style={{ fontSize: 27 }}>{lead.hospital}</h2><p className="p-mu">{lead.name}, {lead.industry_other || INDUSTRIES[lead.industry].tab}</p></div><State s={stateOf(r, now)} /></div>
        <p style={{ marginTop: 12 }}>{nicePhone(lead.phone)}{lead.email ? <><br />{lead.email}</> : null}{lead.website ? <><br /><a className="p-lnk" href={lead.website} target="_blank" rel="noopener noreferrer">{hostOf(lead.website)}</a></> : null}</p>
        <div className="p-ac" style={{ marginTop: 16 }}><a className="p-b p-g" href={waLink(lead.phone, message)} target="_blank" rel="noopener"><Ic i="chat" s={19} />WhatsApp</a><a className="p-b" href={`tel:${lead.phone}`}><Ic i="call" s={19} />Call</a><a className="p-b" href={`/team/report/${r.id}`}>Slides</a></div>
        <div className="p-st" role="group" aria-label="Stage">{STAGES.map((s, i) => <button type="button" key={s} className={`${i <= STAGES.indexOf(r.stage) ? "p-dn" : ""} ${s === r.stage ? "p-cu" : ""}`} aria-pressed={s === r.stage} onClick={() => stage(s)}>{STAGE_NAMES[s]}</button>)}</div>
        {r.stage === "won" && r.amount ? <p style={{ marginTop: 12 }}>Won: <b>₹{r.amount.toLocaleString("en-IN")}</b></p> : null}
      </section>
      <section>
        <h3>Report call</h3>
        {up ? (
          <>
            <div className="p-now"><Ic i="cal" s={24} /><div style={{ flex: 1 }}><b>{nearDay(dayKey(up.start), now)}, {clock(up.start)}</b><p className="p-mu p-sm">{HOW_NAMES[up.how]}, with {up.who}</p></div></div>
            {up.note ? <p className="p-sm" style={{ marginTop: 10 }}>Note: {up.note}</p> : null}
            <div className="p-ac" style={{ marginTop: 12 }}><Btn look="k" onClick={() => open({ k: "call", lead: r.id, call: up.id })}>Change date or time</Btn><Btn look="r" onClick={() => open({ k: "cancel", lead: r.id, call: up.id })}>Cancel call</Btn>{up.join ? <Join r={r} c={up} look="" /> : null}</div>
          </>
        ) : (
          <>
            <p className="p-mu" style={{ margin: "4px 0 12px" }}>{past ? `Last call: ${dayName(past.start)}, ${past.state === "came" ? "they came" : past.state === "missed" ? "they didn’t come" : "did they come?"}.` : r.untimed ? "Booked in Calendly’s own window. See the time in Calendly." : "No call booked."}</p>
            <Btn look="k" onClick={() => open({ k: "call", lead: r.id, call: past?.state === "came" ? undefined : past?.id })}><Ic i="cal" s={19} />{past?.state === "up" ? "Say what happened" : past ? "Book another call" : "Book a call"}</Btn>
          </>
        )}
        {r.note ? <p className="p-sm" style={{ marginTop: 12 }}>They asked: {r.note}</p> : null}
        <CallNotes r={r} c={shown ?? r.calls.filter((c) => c.tell).at(-1)} />
      </section>
      <section>
        <h3>What we found</h3>
        {found.map((t) => <div className="p-fx" key={t}><Ic i="warn" s={20} /><span>{t}</span></div>)}
        {rest > 0 && r.checked ? <div className="p-fx p-mu"><Ic i="eye" s={20} /><span>{["", "One", "Two", "Three", "Four", "Five"][rest] ?? rest} more to review with them on the call</span></div> : null}
        {found.length ? null : <p className="p-mu" style={{ marginTop: 6 }}>{r.checked ? "No problems found." : r.addedBy ? "This website hasn’t been checked." : "The website couldn’t be read. Look at it by hand."}</p>}
      </section>
      <section>
        <h3>Message</h3>
        <div className="p-msg"><textarea aria-label="WhatsApp message" value={message} onChange={(e) => draft(`m-${r.id}`, e.target.value)} /></div>
        <a className="p-b p-g" href={waLink(lead.phone, message)} target="_blank" rel="noopener">Open in WhatsApp</a>
      </section>
      <section>
        <h3>Follow up</h3>
        <div className="p-op" style={{ marginTop: 10 }}>
          {([["Tomorrow", 1], ["In 3 days", 3], ["Next week", 7]] as const).map(([t, n]) => {
            const day = addDays(today, n), on = r.follow === day;
            return <button type="button" key={t} className={on ? "p-on" : ""} aria-pressed={on} onClick={() => run(r.id, { do: "follow", day: on ? null : day }, on ? "Reminder removed" : `Reminder set for ${dayName(`${day}T06:00:00Z`)}`)}>{t}</button>;
          })}
          <input className="p-in" type="date" aria-label="Another day" style={{ width: "auto" }} min={addDays(today, 1)} value={r.follow ?? ""} onChange={(e) => (!e.target.value || e.target.value > today) && run(r.id, { do: "follow", day: e.target.value || null }, e.target.value ? `Reminder set for ${dayName(`${e.target.value}T06:00:00Z`)}` : "Reminder removed")} />
        </div>
        <Notes r={r} />
        <label htmlFor="ow" style={{ display: "block", fontWeight: 700, margin: "18px 0 8px" }}>Person in charge</label>
        <select className="p-in" id="ow" value={r.owner ?? ""} onChange={async (e) => {
          say("Saving…");
          const got = await send({ do: "notes", id: r.id, owner: e.target.value || null });
          say(got.ok ? "Saved" : { text: got.error ?? "That wasn’t saved.", bad: true });
        }}><option value="">Nobody yet</option>{settings.team.map((m) => <option key={m.name}>{m.name}</option>)}</select>
      </section>
      <section>
        <h3>History</h3>
        <ul className="p-hist">
          {history.map((h, i) => <li key={i}><b>{h.what}</b>{h.by}, {shortTime(h.at)}</li>)}
          {r.asked && !r.history.some((h) => h.what === "Asked on WhatsApp") ? <li><b>Asked on WhatsApp</b></li> : null}
          <li><b>{r.addedBy ? "Added" : r.checked ? "Website checked" : "Came in"}</b>{shortTime(r.createdAt)}</li>
          {r.addedBy ? null : <li><b>Came from {sourceOf(r)}</b>{adOf(r) === "No ad" ? "No ad details" : `Ad “${adOf(r)}”`}</li>}
          {r.email && !r.email.ok ? <li><b>The email to you about this lead didn’t go out</b>{r.email.why}</li> : null}
        </ul>
        <button type="button" className="p-lnk" style={{ marginTop: 12, color: r.lost ? undefined : "#9B2C10" }} onClick={() => run(r.id, { do: "lost", on: !r.lost }, r.lost ? `${lead.hospital} is back` : `${lead.hospital} is not a fit${up ? ". Call cancelled" : ""}`)}>{r.lost ? "Put back in the list" : "Not a fit"}</button>
        <button type="button" className="p-lnk" style={{ marginTop: 12, marginLeft: 22, color: r.spam ? undefined : "#9B2C10" }} onClick={() => run(r.id, { do: "spam", on: !r.spam }, r.spam ? `${lead.hospital} is not spam` : `${lead.hospital} moved to Spam${up ? ". Call cancelled" : ""}`)}>{r.spam ? "Not spam" : "Spam"}</button>
      </section>
    </div>
  );
}

/** Saves by itself a moment after the last letter. New data never replaces what is being typed. */
function Notes({ r }: { r: Row }) {
  const { send, drafts, draft } = usePanel();
  const key = `n-${r.id}`, typed = drafts[key];
  const [said, setSaid] = useState("");
  const newest = useRef(typed);
  newest.current = typed;
  useEffect(() => {
    if (typed === undefined) return;
    const timer = setTimeout(async () => {
      setSaid("Saving…");
      const got = await send({ do: "notes", id: r.id, notes: typed });
      if (got.ok && newest.current === typed) draft(key, undefined);
      setSaid(got.ok ? "Saved" : `Not saved. ${got.error ?? ""}`);
    }, 900);
    return () => clearTimeout(timer);
  }, [typed, key, r.id, send, draft]);
  return (
    <>
      <label htmlFor="nt" style={{ display: "block", fontWeight: 700, margin: "18px 0 8px" }}>Notes<span className="p-mu p-sm" role="status" style={{ marginLeft: 10, fontWeight: 500 }}>{said}</span></label>
      <textarea className="p-in" id="nt" rows={3} maxLength={4000} placeholder="What did they say?" value={typed ?? r.notes ?? ""} onChange={(e) => (draft(key, e.target.value), setSaid(""))} />
    </>
  );
}
