"use client";
import { useState } from "react";
import { ASK, BEFORE, OUTCOMES, type AdsAudit, type AdsKey, type Outcome } from "@/lib/ads-audit";
import { ALL_AD_FIELDS } from "@/lib/details";
import { CHECKLIST } from "@/lib/hospital-ads";
import { hasBooked, liveCall, sourceOf, type Row } from "@/lib/crm";
import { fullTime } from "@/lib/times";
import { AutoText } from "./AutoText";
import { usePanel } from "./state";

export const TOTALS = "Totals only, no patient names.";
const FIELD_NAMES: Record<(typeof ALL_AD_FIELDS)[number], string> = { utm_source: "Source", utm_medium: "Medium", utm_campaign: "Campaign", utm_content: "Ad", utm_term: "Search word", utm_id: "Campaign number", fbclid: "Facebook click", gclid: "Google click" };

/** For an ads audit: where they came from, and the team's notes before, during and after the call. */
export function AdsNotes({ r }: { r: Row }) {
  const { send, say, now } = usePanel();
  const a: AdsAudit = r.ads ?? {};
  // Shown at once while it saves.
  const [wait, setWait] = useState<Record<string, unknown>>({});
  const save = async (key: AdsKey, value: unknown) => {
    setWait((w) => ({ ...w, [key]: value }));
    const got = await send({ do: "ads", id: r.id, key, value });
    setWait(({ [key]: _, ...rest }) => rest);
    if (!got.ok) say({ text: got.error ?? "That wasn’t saved.", bad: true });
  };
  const is = (key: AdsKey) => !!(key in wait ? wait[key] : a[key]);
  const tick = (key: AdsKey, label: string, off?: string) => <label className="p-ck" key={key}><input type="checkbox" checked={!off && is(key)} disabled={!!off} onChange={(e) => save(key, e.target.checked)} /><span>{label}{off ? <span className="p-tg p-off" style={{ marginLeft: 10, padding: "2px 10px" }}>{off}</span> : null}</span></label>;
  const box = (key: AdsKey, label: string, more: Partial<Parameters<typeof AutoText>[0]> = {}) => <AutoText key={key} draftKey={`a-${r.id}-${key}`} label={label} value={String(a[key] ?? "")} body={(value) => ({ do: "ads", id: r.id, key, value })} rows={2} hint={more.numeric ? undefined : TOTALS} {...more} />;
  const call = liveCall(r), over = r.calls.some((c) => c.state === "came") || (!!call && Date.parse(call.start) <= now);
  const allowed = is("test_ok");
  const outcome = ("outcome" in wait ? wait.outcome : a.outcome) as Outcome | null | undefined;
  const count = (n: number, of: number) => <span className="p-mu p-sm">{n} of {of} done</span>;
  const from = ALL_AD_FIELDS.filter((k) => r.lead[k]);
  const groups = CHECKLIST.filter((g) => a[`f_${g.key}`] || a[`x_${g.key}`]).length;
  const [open] = useState(over ? "call" : "before");

  return (
    <>
      <section>
        <h3>Where they came from</h3>
        <dl className="p-dl2">
          <div><dt>Came from</dt><dd>{sourceOf(r)}</dd></div>
          {from.map((k) => <div key={k}><dt>{FIELD_NAMES[k]}</dt><dd>{r.lead[k]}</dd></div>)}
          <div><dt>Picked a time</dt><dd>{call ? fullTime(call.start) : hasBooked(r) ? "Yes" : "Not yet"}</dd></div>
        </dl>
      </section>
      <section>
        <details className="p-ph" open={open === "before"}>
          <summary><h3>Before the call: short audit</h3>{count(BEFORE.filter((b) => is(b.key)).length, BEFORE.length)}</summary>
          {BEFORE.map((b) => tick(b.key, b.text))}
          {box("b_notes", "Notes from the short audit", { rows: 3 })}
        </details>
      </section>
      <section>
        <details className="p-ph" open={open === "call"}>
          <summary><h3>On the call: questions</h3>{count(ASK.filter((q) => a[q.key]).length, ASK.length)}</summary>
          <p className="p-mu p-sm" style={{ marginTop: 8 }}>{TOTALS}</p>
          {ASK.map((q) => box(q.key, q.text, q.total ? { numeric: true, most: 20 } : {}))}
        </details>
      </section>
      <section>
        <details className="p-ph" open={open === "call"}>
          <summary><h3>On the call: live audit</h3>{count(groups, CHECKLIST.length)}</summary>
          {CHECKLIST.map((g) => (
            <div className="p-gr" key={g.key} role="group" aria-label={g.title}>
              <h3>{g.title}</h3>
              <p className="p-mu p-sm">{g.items.map((x) => (/[?.!]$/.test(x) ? x : `${x}.`)).join(" ")}</p>
              {g.key === "calls" ? <>{tick("test_ok", "They allowed one test enquiry")}{tick("test_done", "Test enquiry sent and timed", allowed ? undefined : "Not allowed")}</> : null}
              {box(`f_${g.key}`, "Finding")}{box(`x_${g.key}`, "Fix")}
            </div>
          ))}
        </details>
      </section>
      <section>
        <details className="p-ph" open={open === "call"}>
          <summary><h3>After the call</h3><span className="p-mu p-sm">{outcome ? OUTCOMES[outcome] : "No result yet"}</span></summary>
          {box("fixes", "Fix list, in order", { rows: 5, placeholder: "One fix on each line, the most important first" })}
          <div className="p-fd" role="group" aria-label="Result"><span className="p-lb">Result</span><div className="p-op">{(Object.keys(OUTCOMES) as Outcome[]).map((k) => <button type="button" key={k} className={outcome === k ? "p-on" : ""} aria-pressed={outcome === k} onClick={() => save("outcome", outcome === k ? null : k)}>{OUTCOMES[k]}</button>)}</div></div>
        </details>
      </section>
    </>
  );
}
