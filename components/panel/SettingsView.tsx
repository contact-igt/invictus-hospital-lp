"use client";
import { useState } from "react";
import type { Settings } from "@/lib/crm";
import { addDays, clock, dayKey, dayName, istTime } from "@/lib/times";
import { Btn, Ic, Tag, type IconName } from "./bits";
import { usePanel } from "./state";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TIMES = Array.from({ length: 28 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const WHEN = [["lead", "New lead"], ["booked", "Call booked"], ["moved", "Call moved"], ["cancelled", "Call cancelled"]] as const;
const GOOGLE: Record<string, [string, boolean]> = {
  ok: ["Google Calendar is connected. Calls coming up are being added now.", true], wrong: ["That is a different Google account, so nothing was saved. Choose the one shown below.", false],
  permission: ["Google Calendar wasn’t connected, because the permission to change events wasn’t ticked. Try again and tick it.", false], cancelled: ["Google Calendar wasn’t connected.", false],
  failed: ["Google Calendar couldn’t be connected. Please try again.", false], setup: ["Google Calendar needs its keys first. Press Connect for the steps.", false],
};

export function SettingsView({ google }: { google?: string }) {
  const { conn, settings, me, open, send, say, rows } = usePanel();
  const [busy, setBusy] = useState("");
  const run = async (key: string, body: object, done: string) => {
    setBusy(key);
    const got = await send(body);
    setBusy("");
    say(got.ok ? done : { text: got.error ?? "That didn’t work.", bad: true });
  };
  const failed = [...rows.flatMap((r) => (r.email && !r.email.ok ? [r.email.why] : [])), ...rows.flatMap((r) => r.calls.flatMap((c) => c.mail?.filter((m) => m.state === "failed").map((m) => m.why) ?? []))];
  const row = (icon: IconName, name: string, on: boolean, text: string, what: "mail" | "calendly" | "google" | "store", off = "Not connected") => (
    <div className="p-sw"><span><Ic i={icon} s={23} /></span><div><b>{name}</b><p className="p-mu p-sm" style={{ overflowWrap: "anywhere" }}>{on ? text : `${off}. ${text}`}</p></div>{on ? <Tag look="on" icon="ok">Connected</Tag> : <Btn look="k" aria-label={`Connect ${name}`} onClick={() => open({ k: "connect", what })}>Connect</Btn>}</div>
  );
  const g = conn.google.state;
  const note = google ? GOOGLE[google] : undefined;
  return (
    <>
      <header className="p-hd"><div><h1>Settings</h1></div></header>
      {note ? <div className={`p-note ${note[1] ? "p-fine" : ""}`} role="status"><span>{note[0]}</span></div> : null}
      <div className="p-two" style={{ marginTop: 0 }}>
        <div>
          <section className="p-cd">
            <h2 style={{ marginBottom: 14 }}>Connections</h2>
            {row("mail", "New-lead and call emails", conn.mail.on, conn.mail.on ? `Sent to ${conn.mail.to}` : "You won’t hear about new leads or calls", "mail")}
            {conn.calendly.on || g !== "on" ? row("cal", "Calendly", conn.calendly.on, conn.calendly.on ? (conn.calendly.live ? "Moves and cancellations show here at once" : "Moves and cancellations show here within a few minutes of opening the panel") : "Only needed if you don’t use Google Calendar for bookings", "calendly") : null}
            {row("cal", "Google Calendar", g === "on", g === "on" ? `${conn.google.email}. ${conn.calendly.on ? "" : "Visitors book here, in your call hours, when you aren’t busy. "}Change calls here, not in Google Calendar.` : g === "broken" ? (conn.calendly.on ? "Connect it again to add new calls" : "Connect it again. Until then visitors can’t pick a time") : conn.calendly.on ? "Calls you add won’t reach your calendar" : "Visitors can’t pick a time yet", "google", g === "broken" ? "Disconnected" : undefined)}
            {row("ok", "Saved leads", conn.store !== "none", conn.store === "none" ? "Leads can’t be kept yet" : "Every lead is kept. Nothing is deleted", "store")}
            <div className="p-row">
              {conn.mail.on ? <Btn disabled={!!busy} onClick={() => run("mail", { do: "test-email" }, "Sent. Check your inbox and spam folder.")}>{busy === "mail" ? "Sending…" : "Send a test email"}</Btn> : null}
              {g === "on" ? <Btn disabled={!!busy} onClick={() => run("event", { do: "test-event" }, "Added. Look at tomorrow, 11:00 am, in your calendar.")}>{busy === "event" ? "Adding…" : "Add a test event"}</Btn> : null}
              {conn.calendly.on && !conn.calendly.live ? <Btn disabled={!!busy} onClick={() => run("live", { do: "calendly-live" }, "Done. Calendly now tells the panel at once.")}>{busy === "live" ? "Connecting…" : "Show Calendly changes at once"}</Btn> : null}
              {g === "on" || g === "broken" ? <Btn look="r" disabled={!!busy} onClick={() => run("off", { do: "google-off" }, "Google Calendar is disconnected. Events already there stay.")}>{busy === "off" ? "Disconnecting…" : "Disconnect Google Calendar"}</Btn> : null}
            </div>
            {failed.length ? <p className="p-err">{failed.length} {failed.length === 1 ? "email" : "emails"} didn’t go out. {failed.at(-1)}</p> : null}
          </section>
          <section className="p-cd" style={{ marginTop: 20 }}>
            <h2>Email me when</h2>
            <div className="p-mails">{WHEN.map(([k, t]) => <label className="p-ck" key={k}><input type="checkbox" role="switch" checked={settings.mail[k]} disabled={!!busy} onChange={(e) => run(k, { do: "mail-when", kind: k, on: e.target.checked }, "Saved")} />{t}</label>)}</div>
            <p className="p-mu p-sm" style={{ marginTop: 8 }}>A list of the day’s calls and follow-ups also comes at about 9:30 am once the website is online.</p>
          </section>
          <section className="p-cd" style={{ marginTop: 20 }}>
            <h2 style={{ marginBottom: 14 }}>Team</h2>
            {settings.team.map((m, i) => (
              <div className="p-up" key={m.name} style={{ gridTemplateColumns: "44px minmax(0,1fr) auto" }}>
                <span className="p-ib" style={{ width: 44, height: 44, background: "#DDF3EA", boxShadow: "none", fontWeight: 700 }} aria-hidden="true">{m.name[0].toUpperCase()}{m.name.match(/\d$/)?.[0]}</span>
                <b style={{ overflowWrap: "anywhere" }}>{m.name}{m.name === me ? <span className="p-mu p-sm" style={{ fontWeight: 500 }}> (you)</span> : null}
                  <span className="p-mu p-sm" style={{ display: "block", fontWeight: 500 }}>{m.email ?? "Not invited to calls by email"} <button type="button" className="p-lnk" aria-label={`${m.email ? "Change" : "Add"} email for ${m.name}`} onClick={() => open({ k: "mate-email", name: m.name })}>{m.email ? "Change" : "Add email"}</button></span></b>
                {i ? <button type="button" className="p-lnk" disabled={!!busy} aria-label={`Remove ${m.name}`} onClick={() => run(m.name, { do: "team-remove", name: m.name }, `${m.name} was removed`)}>{busy === m.name ? "Removing…" : "Remove"}</button> : <span className="p-mu p-sm">Admin</span>}
              </div>
            ))}
            <div className="p-row"><Btn onClick={() => open({ k: "mate" })}><Ic i="plus" s={19} />Add a teammate</Btn>{settings.team.length > 1 ? <Btn onClick={() => open({ k: "me" })}>I’m someone else</Btn> : null}</div>
          </section>
        </div>
        <Hours key={JSON.stringify([settings.hours, settings.len, settings.off])} />
      </div>
    </>
  );
}

/** Keeps what is being changed until it is saved. */
function Hours() {
  const { settings, send, say, now, conn } = usePanel();
  const [f, setF] = useState<Pick<Settings, "hours" | "len" | "off">>({ hours: settings.hours, len: settings.len, off: settings.off });
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const today = dayKey(new Date(now).toISOString());
  const changed = JSON.stringify(f) !== JSON.stringify({ hours: settings.hours, len: settings.len, off: settings.off });
  const wrong = DAYS.find((_, i) => f.hours[i] && f.hours[i]![0] >= f.hours[i]![1]);
  const hour = (day: number, at: 0 | 1, t: string) => setF({ ...f, hours: f.hours.map((h, i) => (i === day && h ? (at ? [h[0], t] : [t, h[1]]) : h)) });
  const pick = (day: number, at: 0 | 1) => (
    <select className="p-in" aria-label={`${DAYS[day]} ${at ? "until" : "from"}`} value={f.hours[day]![at]} onChange={(e) => hour(day, at, e.target.value)}>{TIMES.map((t) => <option key={t} value={t}>{clock(istTime("2027-01-04", t))}</option>)}</select>
  );
  const save = async () => {
    setBusy(true);
    const got = await send({ do: "hours", ...f });
    setBusy(false);
    say(got.ok ? "Call hours saved" : { text: got.error ?? "That wasn’t saved.", bad: true });
  };
  return (
    <section className="p-cd">
      <h2 style={{ marginBottom: 10 }}>Call hours</h2>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => <div className="p-dy" key={d}><b>{DAYS[d]}</b>{f.hours[d] ? <div>{pick(d, 0)}to{pick(d, 1)}</div> : <span className="p-mu">Closed</span>}</div>)}
      <div className="p-fd" role="group" aria-label="How long is a call?"><span className="p-lb">How long is a call?</span><div className="p-op">{[15, 30, 45].map((m) => <button type="button" key={m} className={f.len === m ? "p-on" : ""} aria-pressed={f.len === m} onClick={() => setF({ ...f, len: m })}>{m} minutes</button>)}</div></div>
      <div className="p-fd" role="group" aria-label="Days off">
        <span className="p-lb">Days off</span>
        <div className="p-op">
          {f.off.filter((d) => d >= today).map((d) => <button type="button" key={d} className="p-on" aria-label={`Remove ${dayName(`${d}T06:00:00Z`)}`} onClick={() => setF({ ...f, off: f.off.filter((x) => x !== d) })}>{dayName(`${d}T06:00:00Z`).split(", ")[1]} <Ic i="x" s={15} /></button>)}
          {adding ? <input className="p-in" type="date" aria-label="Day off" style={{ width: "auto" }} autoFocus min={addDays(today, 0)} onBlur={(e) => {
            const day = e.target.value;
            if (day >= today && !f.off.includes(day)) setF({ ...f, off: [...f.off, day].sort() });
            setAdding(false);
          }} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /> : <button type="button" onClick={() => setAdding(true)}><Ic i="plus" s={17} />Add a day</button>}
        </div>
      </div>
      {conn.calendly.on ? <p className="p-mu p-sm" style={{ marginTop: 18 }}>Calendly keeps its own hours and call length. Set the same ones there.</p> : <p className="p-mu p-sm" style={{ marginTop: 18 }}>Visitors can book inside these hours, from 2 hours ahead up to 60 days ahead. Times when you are busy in Google Calendar are left out.</p>}
      {wrong ? <p className="p-err" role="alert">{wrong} must end later than it starts.</p> : null}
      <div className="p-fd"><Btn look="k" disabled={!changed || busy || !!wrong} onClick={save}>{busy ? "Saving…" : changed ? "Save call hours" : "Call hours are saved"}</Btn></div>
    </section>
  );
}
