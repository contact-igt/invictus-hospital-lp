"use client";
import { useState } from "react";
import { waLink, type Call, type Row } from "@/lib/crm";
import { fullTime } from "@/lib/times";
import { Ic, type IconName } from "./bits";
import { usePanel } from "./state";

/** What still needs attention on a call, and whether it reached Calendly and Google Calendar. */
export function CallNotes({ r, c }: { r: Row; c?: Call }) {
  const { conn, send, say, open } = usePanel();
  const [busy, setBusy] = useState("");
  const again = async (what: string) => {
    setBusy(what);
    const got = await send({ do: `again-${what}`, id: r.id, call: c?.id });
    setBusy("");
    if (!got.ok) say({ text: got.error ?? "That didn’t work.", bad: true });
  };
  const Again = ({ what }: { what: string }) => <button type="button" className="p-lnk" disabled={!!busy} onClick={() => again(what)}>{busy === what ? "Trying…" : "Try again"}</button>;
  const line = (icon: IconName, look: string, body: React.ReactNode) => <p className={look}><Ic i={icon} s={18} /><span>{body}</span></p>;
  const up = c?.state === "up";
  const inGoogle = c?.calendly ? c.calendly.inGoogle : c?.google?.ok;
  const mails = (["you", "them"] as const).map((to) => c?.mail?.find((m) => m.state === "failed" && (m.to === "visitor") === (to === "them")));
  const told = c?.mail?.filter((m) => m.to === "visitor").at(-1);
  return (
    <div className="p-cl">
      {r.failed ? line("warn", "p-bad", <>{r.failed.text}{r.failed.link ? <a className="p-lnk" href={r.failed.link} target="_blank" rel="noopener">Move it in Calendly</a> : null}<button type="button" className="p-lnk" onClick={() => send({ do: "seen", id: r.id })}>OK</button></>) : null}
      {c?.tell && !r.pending ? line("chat", "p-say", <>{r.lead.name} hasn’t been told yet.<a className="p-lnk" href={waLink(r.lead.phone, c.tell)} target="_blank" rel="noopener" onClick={() => void send({ do: "told", id: r.id, call: c.id })}>Send on WhatsApp</a><button type="button" className="p-lnk" onClick={() => send({ do: "told", id: r.id, call: c.id, skip: true })}>Already told</button></>) : null}
      {c?.leftover ? line("warn", "p-bad", <>The old time, {fullTime(c.leftover.start)}, is still in Calendly. {c.leftover.why}<Again what="calendly" /></>) : null}
      {c?.differs ? line("warn", "p-bad", c.differs) : null}
      {mails.map((m) => m ? <div key={m.key}>{line("warn", "p-bad", <>The email to {m.to === "visitor" ? r.lead.name : "you"} didn’t go out. {m.why}<Again what="mail" /></>)}</div> : null)}
      {told?.state === "sent" ? line("mail", "p-good", `${told.kind === "booked" ? "Details" : told.kind === "moved" ? "New time" : "Cancellation"} emailed to ${r.lead.name}`) : null}
      {up && c.invite && c.google?.start === c.start && told?.state !== "sent" ? line("mail", "p-good", `Google emailed ${r.lead.name} the invitation`) : null}
      {up && !c.calendly && (conn.calendly.on || conn.google.state !== "on") ? line("eye", "", conn.calendly.on ? "Added by hand, so it isn’t in Calendly." : "Only in this panel. Calendly isn’t connected, so it was not updated.") : null}
      {up ? inGoogle ? line("ok", "p-good", "In your Google Calendar")
        : line("clock", "", <>Not in Google Calendar yet{c.calendly ? ". Calendly adds this one." : c.google?.why && conn.google.state === "on" ? `. ${c.google.why}` : ""}{c.calendly ? null : conn.google.state === "on" ? <Again what="google" /> : <button type="button" className="p-lnk" onClick={() => open({ k: "connect", what: "google" })}>Connect</button>}</>) : null}
    </div>
  );
}
