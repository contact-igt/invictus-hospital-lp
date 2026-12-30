"use client";
import { useEffect, useRef, useState } from "react";
import { INDUSTRIES, INDUSTRY_KEYS } from "@/lib/industries";
import { blocked, HOW_NAMES, HOWS, isDayOff, isOver, liveCall, money, REASONS, startsOn, takenBy, tellCancelled, tellMoved, TYPE_NAMES, typeOf, type Call, type How, type LeadType } from "@/lib/crm";
import { addDays, clock, dayKey, dayName, hhmmOf, istTime, mondayOf, weekday } from "@/lib/times";
import { Btn, Ic, Round } from "./bits";
import { CallNotes } from "./CallNotes";
import { Connect } from "./Connect";
import { usePanel, type Drawer } from "./state";
import { useRouter } from "next/navigation";

/** Slides in from the right, or up from the bottom on a phone. Escape closes it and the keyboard stays inside. */
export function Drawers() {
  const { drawer, shut } = usePanel();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (drawer && !box.current?.open) {
      box.current?.showModal();
      box.current?.querySelector<HTMLElement>("[data-first]")?.focus(); // otherwise the browser picks the close button
    }
    if (!drawer && box.current?.open) box.current.close();
  }, [drawer]);
  return (
    <dialog ref={box} className="p-ov" aria-labelledby="dh" onCancel={(e) => (e.preventDefault(), shut())} onPointerDown={(e) => e.target === e.currentTarget && shut()}>
      {drawer ? <div className="p-dr">{which(drawer)}</div> : null}
    </dialog>
  );
}
const which = (d: Drawer) => {
  switch (d.k) {
    case "call": return <CallDrawer key={`${d.lead}-${d.call}-${d.day}-${d.time}`} d={d} />;
    case "cancel": return <Cancel d={d} />;
    case "won": return <Won id={d.lead} />;
    case "add": return <AddLead call={d.call} />;
    case "mate": return <Mate />;
    case "mate-email": return <MateEmail name={d.name} />;
    case "me": return <Me />;
    case "connect": return <Connect what={d.what} />;
  }
};
export function Head({ children }: { children: React.ReactNode }) {
  const { shut } = usePanel();
  return <div className="p-tl"><h2 id="dh" style={{ fontSize: 27 }}>{children}</h2><Round icon="x" label="Close" onClick={shut} /></div>;
}
const Wrong = ({ children }: { children?: string }) => <p className="p-err" role="alert" hidden={!children}>{children}</p>;
export const nearDay = (day: string, now: number) => {
  const today = dayKey(new Date(now).toISOString());
  return day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : dayName(`${day}T06:00:00Z`);
};

function CallDrawer({ d }: { d: Extract<Drawer, { k: "call" }> }) {
  const p = usePanel();
  const { rows, settings, now, conn, open } = p;
  const today = dayKey(new Date(now).toISOString());
  const [leadId, setLead] = useState(d.lead ?? "");
  const r = rows.find((x) => x.id === leadId);
  const c = r?.calls.find((x) => x.id === d.call);
  const past = !!c && Date.parse(c.start) <= now;
  const again = c && past ? r?.calls.find((x) => x.id !== c.id && x.state === "up" && Date.parse(x.start) > now) : undefined;
  const already = !c && r ? r.calls.find((x) => x.state === "up" && !isOver(x, now)) : undefined;

  const start = (x?: Call) => {
    const old = !!x && Date.parse(x.start) <= Date.now();
    return {
      rev: x?.rev ?? 0, day: x && !old ? dayKey(x.start) : d.day ?? "", time: x && !old ? hhmmOf(x.start) : d.time ?? "",
      how: (x?.how ?? "meet") as How, who: x?.who && settings.team.some((m) => m.name === x.who) ? x.who : p.me ?? settings.team[0].name, note: old ? "" : x?.note ?? "",
      outcome: x?.state === "came" || x?.state === "missed" ? x.state : undefined as "came" | "missed" | undefined,
    };
  };
  const [f, setF] = useState(() => start(c));
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const set = (more: Partial<typeof f>) => (setF((o) => ({ ...o, ...more })), setWrong(""));

  // ---- Days: six open days at a time, never before today
  const open6 = (from: string) => {
    const out: string[] = [];
    for (let day = from, i = 0; out.length < 6 && i < 60; day = addDays(day, 1), i++) if (settings.hours[weekday(day)]) out.push(day);
    return out;
  };
  const [from, setFrom] = useState(() => (f.day && mondayOf(f.day) > today ? mondayOf(f.day) : today));
  const days = open6(from);

  // ---- Free times. Calendly's own open times count for its calls and for the owner, whose calendar it is.
  const kind = r ? typeOf(r) : "website", inMonth = (m: string) => free[`${kind} ${m}`];
  const usesCalendly = conn.calendly.on && ((!!c?.calendly && !past) || f.who === settings.team[0].name);
  const [free, setFree] = useState<Record<string, { times: string[] | null; down?: string }>>({});
  const months = usesCalendly ? [...new Set([...days, f.day].filter(Boolean).map((x) => x.slice(0, 7)))].join() : "";
  useEffect(() => {
    let gone = false;
    for (const m of months.split(",").filter((m) => m && !inMonth(m))) {
      fetch(`/api/team/panel?free=${m}&type=${kind}`, { cache: "no-store" }).then((x) => x.json()).catch(() => ({ times: null, down: "Calendly didn’t answer." })).then((x) => !gone && setFree((o) => ({ ...o, [`${kind} ${m}`]: x })));
    }
    return () => void (gone = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [months, kind]);
  const openIn = (day: string) => (usesCalendly ? inMonth(day.slice(0, 7))?.times ?? null : null);
  const checking = usesCalendly && !!f.day && !inMonth(f.day.slice(0, 7));
  const down = usesCalendly && f.day ? inMonth(f.day.slice(0, 7))?.down : undefined;
  const taken = takenBy(rows);
  const why = (day: string, t: string, who = f.who) => blocked(settings, taken, { start: istTime(day, t), who, except: past ? "" : c?.id, now, open: c && !past && istTime(day, t) === c.start ? null : openIn(day) });
  const timesOf = (day: string) => {
    const extra = (openIn(day) ?? []).filter((iso) => dayKey(iso) === day).map(hhmmOf);
    return [...new Set([...startsOn(settings, day), ...extra, ...(c && !past && dayKey(c.start) === day ? [hhmmOf(c.start)] : [])])].sort();
  };
  const dayShut = (day: string) => day < today || isDayOff(settings, day) || timesOf(day).every((t) => why(day, t));
  const slots = timesOf(f.day || days[0] || today);

  const iso = f.day && f.time ? istTime(f.day, f.time) : "";
  const moved = !!c && !past && !!iso && iso !== c.start;
  const books = !!iso && (!c || past);
  const changed = !c || moved || books || (past ? f.outcome !== undefined && f.outcome !== c.state : f.how !== c.how || f.who !== c.who || f.note !== (c.note ?? ""));
  const ready = !again && !already && !busy && (past ? (books ? !!(f.outcome || c!.state !== "up") : f.outcome !== undefined && f.outcome !== c!.state) : !!iso && changed);
  const short = iso ? `${dayName(iso).slice(0, 3)}, ${clock(iso)}` : "";

  const save = async () => {
    if (!r) return setWrong("Choose who the call is with.");
    const call = { start: iso, how: f.how, who: f.who, note: f.note.trim(), tell };
    setBusy(true);
    const got = c && past && !books ? await p.make(r.id, { do: "outcome", call: c.id, rev: f.rev, state: f.outcome! }, `${r.lead.hospital}: ${f.outcome === "came" ? "they came" : "they didn’t come"}`)
      : c && !past ? await p.make(r.id, { do: "edit", call: c.id, rev: f.rev, ...call, tell: moved && tell }, moved ? `${r.lead.hospital}: ${dayName(iso)}, ${clock(iso)}` : "Saved")
      : await p.make(r.id, { do: "book", ...call, ...(c ? { replaces: c.id, outcome: f.outcome } : {}) }, `${r.lead.hospital}: ${dayName(iso)}, ${clock(iso)}`);
    setBusy(false);
    if (got.ok) return p.shut();
    setWrong(got.error ?? "That wasn’t saved.");
    if (got.newer) setStale(true);
  };
  // Someone else was first: show their version in the boxes. The tick stays as the person set it.
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!stale) return;
    setStale(false);
    setF(start(c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale]);

  return (
    <>
      <div className="p-bd">
        <Head>{c ? "Change this call" : "Add a call"}</Head>
        {r ? <p>{r.lead.hospital}, {r.lead.name}{kind === "ads" ? `. ${TYPE_NAMES.ads}` : ""}{c || d.lead ? null : <button type="button" className="p-lnk" style={{ marginLeft: 8 }} onClick={() => setLead("")}>Someone else</button>}</p> : (
          <div className="p-fd" style={{ marginTop: 8 }}>
            <span className="p-lb">Who is it with?</span>
            <Btn onClick={() => open({ k: "add", call: { day: f.day || undefined, time: f.time || undefined } })}><Ic i="plus" s={18} />Someone new</Btn>
            <label htmlFor="who" style={{ marginTop: 16 }}>Or someone in your leads</label>
            <select className="p-in" id="who" value="" onChange={(e) => (setLead(e.target.value), setWrong(""))}>
              <option value="">Choose a lead</option>
              {rows.filter((x) => !x.lost && !x.spam && !(liveCall(x) && !isOver(liveCall(x)!, now))).map((x) => <option key={x.id} value={x.id}>{x.lead.hospital}, {x.lead.name}{typeOf(x) === "ads" ? ` (${TYPE_NAMES.ads})` : ""}</option>)}
            </select>
          </div>
        )}
        {c ? <div className="p-now"><Ic i="clock" s={24} /><div><span className="p-mu p-sm">{past ? "It was" : "Now"}</span><br /><b>{dayName(c.start)}, {clock(c.start)}</b></div></div> : null}
        {r && c && !past ? <CallNotes r={r} c={c} /> : null}
        {c && past ? <Choice label="What happened?" value={f.outcome} set={(outcome) => set({ outcome })} all={[["came", "They came"], ["missed", "They didn’t come"]]} /> : null}
        {again || already ? (
          <div className="p-now"><Ic i="cal" s={24} /><div style={{ flex: 1 }}><span className="p-mu p-sm">{again ? "Already booked again" : "Already booked"}</span><br /><b>{dayName((again ?? already)!.start)}, {clock((again ?? already)!.start)}</b></div><Btn onClick={() => open({ k: "call", lead: r!.id, call: (again ?? already)!.id })}>Change</Btn></div>
        ) : (
          <>
            <div className="p-fd">
              <div className="p-tl" style={{ marginBottom: 9 }}>
                <span className="p-lb" id="dl" style={{ fontWeight: 700 }}>{past ? "Book it again" : c ? "New day" : "Day"}</span>
                <span style={{ display: "flex", gap: 6 }}>
                  <Round icon="back" label="Earlier days" size={18} disabled={from <= today} style={from <= today ? { opacity: 0.4 } : undefined} onClick={() => setFrom(addDays(from, -7) < today ? today : addDays(from, -7))} />
                  <Round icon="fwd" label="Later days" size={18} onClick={() => setFrom(addDays(from, 7))} />
                </span>
              </div>
              <div className="p-ds" role="group" aria-labelledby="dl">
                {days.map((day) => {
                  const [wd, rest] = dayName(`${day}T06:00:00Z`).split(", ");
                  const shutDay = dayShut(day);
                  return <button type="button" key={day} className={f.day === day ? "p-on" : ""} aria-pressed={f.day === day} aria-label={dayName(`${day}T06:00:00Z`)} disabled={shutDay} title={shutDay ? "No times on this day" : undefined} onClick={() => set({ day, time: f.time && !why(day, f.time) ? f.time : "" })}>{wd}<b>{rest.split(" ")[0]}</b>{rest.split(" ")[1].slice(0, 3)}</button>;
                })}
              </div>
            </div>
            <div className="p-fd">
              <span className="p-lb" id="tl">Time{checking ? <span className="p-mu p-sm" role="status" style={{ marginLeft: 10, fontWeight: 500 }}>Checking Calendly…</span> : null}</span>
              <div className="p-ts" role="group" aria-labelledby="tl">
                {slots.map((t) => {
                  const no = !f.day ? "Pick a day first" : checking ? "Checking" : (down && c?.calendly && !past && istTime(f.day, t) !== c.start) || why(f.day, t) ? "Not free" : "";
                  return <button type="button" key={t} className={f.time === t ? "p-on" : ""} aria-pressed={f.time === t} disabled={!!no} title={no || undefined} onClick={() => set({ time: t })}>{clock(istTime("2027-01-04", t))}</button>;
                })}
              </div>
              {down ? <p className="p-err">{down} {c?.calendly && !past ? "Its free times can’t be shown, so this call can’t be moved right now." : "Check that you are free then."}</p> : null}
            </div>
            <Choice label="How" value={f.how} set={(how) => set({ how })} all={HOWS.map((h) => [h, HOW_NAMES[h]])} />
            <Choice label="Who takes it" value={f.who} set={(who) => set({ who, time: f.day && f.time && blocked(settings, taken, { start: istTime(f.day, f.time), who, except: past ? "" : c?.id, now }) === "taken" ? "" : f.time })} all={settings.team.map((m) => [m.name, m.name])} />
            {f.who !== settings.team[0].name ? <p className="p-mu p-sm" style={{ marginTop: 8 }}>Visitors can still book this time online, because their calls go to {settings.team[0].name}.</p> : null}
            <div className="p-fd"><label htmlFor="cn">Note for this call</label><textarea className="p-in" id="cn" rows={2} maxLength={1000} placeholder="Only your team sees this" value={f.note} onChange={(e) => set({ note: e.target.value })} />{kind === "ads" ? <p className="p-mu p-sm" style={{ marginTop: 5 }}>Totals only, no patient names.</p> : null}</div>
            {!c || moved || books ? <label className="p-ck" style={{ marginTop: 14 }}><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />Tell {r?.lead.name ?? "them"} on WhatsApp</label> : null}
            {r && iso && tell && (moved || books) ? (
              <>
                <div className="p-msg" style={{ marginTop: 8 }}>{tellMoved(r.lead.name, iso, f.how, moved, kind)}</div>
                <p className="p-mu p-sm">After you save, a button opens WhatsApp with this message. You press send.{moved && c?.calendly && conn.calendly.on ? " Calendly also emails them, once for the new time and once for the old one." : ""}</p>
              </>
            ) : null}
          </>
        )}
        <Wrong>{wrong}</Wrong>
      </div>
      {again || already ? null : (
        <div className="p-fo">
          <Btn look="k" disabled={!ready} onClick={save}>{busy ? "Saving…" : !c ? "Add the call" : moved ? `Move to ${short}` : books ? `Book ${short}` : past && f.outcome === undefined ? "Choose what happened" : !past && !iso ? "Pick a time" : "Save"}</Btn>
          {c?.state === "up" && !past ? <Btn look="r" onClick={() => open({ k: "cancel", lead: r!.id, call: c.id })}>Cancel call</Btn> : null}
        </div>
      )}
    </>
  );
}
export function Choice<T extends string>({ label, value, set, all }: { label: string; value?: T; set: (v: T) => void; all: (readonly [T, string])[] }) {
  return <div className="p-fd" role="group" aria-label={label}><span className="p-lb">{label}</span><div className="p-op">{all.map(([k, t]) => <button type="button" key={k} className={value === k ? "p-on" : ""} aria-pressed={value === k} onClick={() => set(k)}>{t}</button>)}</div></div>;
}

function Cancel({ d }: { d: Extract<Drawer, { k: "cancel" }> }) {
  const { rows, make, shut, now } = usePanel();
  const r = rows.find((x) => x.id === d.lead), c = r?.calls.find((x) => x.id === d.call);
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const [rev] = useState(c?.rev ?? 0);
  if (!r || !c) return <div className="p-bd"><Head>This call is gone</Head></div>;
  const go = async () => {
    setBusy(true);
    const got = await make(r.id, { do: "cancel", call: c.id, rev, reason, tell }, `Call with ${r.lead.hospital} cancelled`);
    setBusy(false);
    if (got.ok) shut();
    else setWrong(got.error ?? "That wasn’t saved.");
  };
  return (
    <>
      <div className="p-bd">
        <Head>Cancel this call?</Head>
        <p>{r.lead.hospital}, {nearDay(dayKey(c.start), now)} at {clock(c.start)}</p>
        <Choice label="Why?" value={reason} set={setReason} all={REASONS.map((x) => [x as string, x])} />
        <label className="p-ck"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />Tell {r.lead.name} on WhatsApp</label>
        {tell ? <div className="p-msg" style={{ marginTop: 8 }}>{tellCancelled(r.lead.name, c.start, typeOf(r))}</div> : null}
        <Wrong>{wrong}</Wrong>
      </div>
      <div className="p-fo"><Btn look="k" disabled={busy || !!wrong} onClick={go}>{busy ? "Saving…" : "Cancel the call"}</Btn><Btn onClick={shut}>Keep it</Btn></div>
    </>
  );
}

function Won({ id }: { id: string }) {
  const { rows, make, shut } = usePanel();
  const r = rows.find((x) => x.id === id);
  const [amount, setAmount] = useState(r?.amount ? String(r.amount) : "");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const n = Number(amount.replace(/\D/g, ""));
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!n) return setWrong("Type the amount in rupees, such as 50000.");
    setBusy(true);
    const got = await make(id, { do: "stage", stage: "won", amount: n }, `${r?.lead.hospital} is a client`);
    setBusy(false);
    if (got.ok) shut();
    else setWrong(got.error ?? "That wasn’t saved.");
  };
  return (
    <form onSubmit={go} style={{ display: "contents" }}>
      <div className="p-bd">
        <Head>{r?.lead.hospital} is a client</Head>
        <div className="p-fd"><label htmlFor="amt">How much is the deal, in rupees?</label><input className="p-in" id="amt" inputMode="numeric" placeholder="50000" value={amount} onChange={(e) => (setAmount(e.target.value), setWrong(""))} autoFocus />{n ? <p className="p-mu p-sm" style={{ marginTop: 8 }}>{money(n)}</p> : null}</div>
        <Wrong>{wrong}</Wrong>
      </div>
      <div className="p-fo"><Btn type="submit" look="k" disabled={busy}>{busy ? "Saving…" : "Mark as won"}</Btn><Btn onClick={shut}>Not yet</Btn></div>
    </form>
  );
}

function AddLead({ call }: { call?: { day?: string; time?: string } }) {
  const { send, shut, say, kind, open } = usePanel();
  const router = useRouter();
  const [type, setType] = useState<LeadType>(kind || "website");
  const [f, setF] = useState<Record<string, string>>({ industry: "health" });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<{ field?: string; text: string } | null>(null);
  const [same, setSame] = useState<{ id: string; name: string } | null>(null);
  const go = async (anyway = false) => {
    setBusy(true);
    const got = await send({ do: "add", ...f, ...(type === "ads" ? { industry: "health" } : {}), type, anyway });
    setBusy(false);
    if (got.same) return setSame(got.same);
    if (!got.ok) return setWrong({ field: got.field, text: got.error ?? "That wasn’t saved." });
    say(`${f.hospital} was added`);
    if (call) return open({ k: "call", lead: got.added, ...call });
    shut();
    router.push(`/team/lead/${got.added}`);
  };
  const box = (k: string, label: string, more: object = {}) => (
    <label key={k}>{label}<input className="p-in" name={k} value={f[k] ?? ""} aria-invalid={wrong?.field === k || undefined} onChange={(e) => (setF({ ...f, [k]: e.target.value }), setWrong(null), k === "phone" && setSame(null))} {...more} />{wrong?.field === k ? <span className="p-err" role="alert" style={{ display: "block" }}>{wrong.text}</span> : null}</label>
  );
  return (
    <form style={{ display: "contents" }} noValidate onSubmit={(e) => (e.preventDefault(), go())}>
      <div className="p-bd">
        <Head>{call ? "Who is the call with?" : "Add a lead"}</Head>
        <p>{!call ? "For someone who phoned or wrote to you." : call.day && call.time ? `Next, you confirm ${dayName(istTime(call.day, call.time))}, ${clock(istTime(call.day, call.time))}.` : "Next, you pick a time."}</p>
        <Choice label="Type" value={type} set={(t) => (setType(t), setSame(null))} all={[["website", TYPE_NAMES.website], ["ads", TYPE_NAMES.ads]]} />
        <div className="p-form">
          {box("hospital", type === "ads" ? "Hospital" : "Business", { autoFocus: true })}{box("name", "Person")}{box("phone", "Phone or WhatsApp", { inputMode: "tel" })}{box("email", "Email, if you have it", { inputMode: "email" })}{box("website", "Website, if they have one", { inputMode: "url" })}
          {type === "ads" ? null : <label>Industry<select className="p-in" value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })}>{INDUSTRY_KEYS.map((k) => <option key={k} value={k}>{INDUSTRIES[k].option}</option>)}</select></label>}
        </div>
        {same ? <div className="p-note" role="alert" style={{ marginTop: 18, marginBottom: 0 }}><span>This phone number is already saved for <b>{same.name}</b>.</span>{call ? <Btn onClick={() => open({ k: "call", lead: same.id, ...call })}>Book for them</Btn> : <Btn onClick={() => (shut(), router.push(`/team/lead/${same.id}`))}>Open it</Btn>}</div> : null}
        <Wrong>{wrong && !wrong.field ? wrong.text : undefined}</Wrong>
      </div>
      <div className="p-fo">{same ? <Btn look="k" disabled={busy} onClick={() => go(true)}>{busy ? "Saving…" : "Add anyway"}</Btn> : <Btn type="submit" look="k" disabled={busy}>{busy ? "Saving…" : call ? "Next" : "Add the lead"}</Btn>}{call ? <Btn onClick={() => open({ k: "call", ...call })}>Back</Btn> : <Btn onClick={shut}>Cancel</Btn>}</div>
    </form>
  );
}

function Mate() {
  const { send, shut, say } = usePanel();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const got = await send({ do: "team-add", name });
    setBusy(false);
    if (!got.ok) return setWrong(got.error ?? "That wasn’t saved.");
    say(`${name.trim()} is in the team`);
    shut();
  };
  return (
    <form onSubmit={go} style={{ display: "contents" }}>
      <div className="p-bd"><Head>Add a teammate</Head><p>They sign in with the same password, then choose their name.</p><div className="p-fd"><label htmlFor="mn">Name</label><input className="p-in" id="mn" maxLength={40} value={name} onChange={(e) => (setName(e.target.value), setWrong(""))} data-first /></div><Wrong>{wrong}</Wrong></div>
      <div className="p-fo"><Btn type="submit" look="k" disabled={busy}>{busy ? "Saving…" : "Add"}</Btn><Btn onClick={shut}>Cancel</Btn></div>
    </form>
  );
}
function MateEmail({ name }: { name: string }) {
  const { settings, conn, send, shut, say } = usePanel();
  const had = settings.team.find((m) => m.name === name)?.email ?? "";
  const [email, setEmail] = useState(had);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const got = await send({ do: "team-email", name, email });
    setBusy(false);
    if (!got.ok) return setWrong(got.error ?? "That wasn’t saved.");
    say(email.trim() ? `Google will invite ${name} to new calls` : `${name} won’t be invited to new calls`);
    shut();
  };
  return (
    <form onSubmit={go} noValidate style={{ display: "contents" }}>
      <div className="p-bd"><Head>Invite {name} to calls</Head><p>Google emails {name} an invitation for each new call they take, and again when it moves or is cancelled. The visitor can see this address too.{conn.calendly.on ? " Calls booked in Calendly are not included." : ""}</p><div className="p-fd"><label htmlFor="me">Email address</label><input className="p-in" id="me" type="email" autoComplete="off" maxLength={200} value={email} onChange={(e) => (setEmail(e.target.value), setWrong(""))} data-first /></div>{had ? <p className="p-mu p-sm">Leave it empty to stop the invitations.</p> : null}<Wrong>{wrong}</Wrong></div>
      <div className="p-fo"><Btn type="submit" look="k" disabled={busy}>{busy ? "Saving…" : "Save"}</Btn><Btn onClick={shut}>Cancel</Btn></div>
    </form>
  );
}
function Me() {
  const { settings, me, send, shut } = usePanel();
  const [wrong, setWrong] = useState("");
  const pick = async (name: string) => {
    const got = await send({ do: "me", name });
    if (got.ok) shut();
    else setWrong(got.error ?? "That wasn’t saved.");
  };
  return <div className="p-bd"><Head>Who are you?</Head><p>Your name is written beside the changes you make. This device remembers it.</p><Choice label="Team" value={me ?? undefined} set={pick} all={settings.team.map((m) => [m.name, m.name])} /><Wrong>{wrong}</Wrong></div>;
}
