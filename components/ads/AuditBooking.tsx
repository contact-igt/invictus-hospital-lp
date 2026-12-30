"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AdsCall } from "@/lib/visit";
import { askedAboutAudit, tellMeta } from "@/lib/ads-track";
import { ASK_BOOKING, CALENDAR_WORDS } from "@/lib/hospital-ads";
import { addMonths, clock, dayKey, dayName, googleCalendarLink, longDate, monthName } from "@/lib/times";
import { whatsappLink } from "@/lib/whatsapp";
import { Icon, PATHS } from "../Icons";
import { Sky } from "../Sky";

const MONTHS_AHEAD = 3, SHOWN = 8;
type Step = "pick" | "booked" | "down" | "unsure";
const thisMonth = () => dayKey(new Date().toISOString()).slice(0, 7);
const Help = ({ className, children }: { className: string; children: React.ReactNode }) => <a className={className} href={whatsappLink(ASK_BOOKING)} target="_blank" rel="noopener" onClick={askedAboutAudit}>{children}</a>;

/** Pick a time, then the confirmation. "You're booked" shows only for a booking the server confirmed. */
export function AuditBooking({ booked: first, ready }: { booked: AdsCall | null; ready: boolean }) {
  const [booked, setBooked] = useState(first);
  const [step, setStep] = useState<Step>(first ? "booked" : ready ? "pick" : "down");
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    scrollTo({ top: 0 });
    box.current?.querySelector<HTMLElement>("[data-step]")?.focus({ preventScroll: true });
  }, [step]);
  const down = useCallback(() => setStep("down"), []);

  return (
    <div className="page ba">
      <main className="bp">
        <aside className="bs">
          <Sky className="sky-ba" preload />
          <Link className="bs-logo" href="/hospital-ads" aria-label="Back to the audit page"><Image src="/images/logo_dark.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" /></Link>
          <div>
            <h1>{step === "booked" ? "You’re booked" : "Choose a time that suits you"}</h1>
            <ul>{["A short audit before we meet", "A live audit on your screen", "The fix, and help with it if you want"].map((x) => <li key={x}><Icon d={PATHS.tick} stroke="#52E0AC" width={2.8} /><span>{x}</span></li>)}</ul>
          </div>
          <p className="bs-foot">30 minutes, free, on Google Meet<br /><Help className="">Need help? WhatsApp us</Help></p>
        </aside>
        <section className="bm">
          <div className="ba-in" ref={box} data-clarity-mask="true">
            {step === "pick" ? <Pick old={booked} onDown={down} onUnsure={() => setStep("unsure")} onBack={() => setStep("booked")} onBooked={(b) => { setBooked(b); setStep("booked"); }} /> : null}
            {step === "booked" && booked ? <Done call={booked} setCall={setBooked} onMove={() => setStep(ready ? "pick" : "down")} /> : null}
            {step === "down" ? (
              <Message title="Our calendar isn’t opening right now" body={`${booked ? "Your booked time still stands. " : "Your details are saved. "}Send us a message and we’ll agree a time with you, or try again.`}>
                <button type="button" className="ba-link" onClick={() => (ready ? setStep("pick") : location.reload())}>Try again</button>
              </Message>
            ) : null}
            {step === "unsure" ? <Message title="We’re not sure that went through" body="Our calendar didn’t answer in time, so the time may already be booked. Check your email, or ask us on WhatsApp before you try again." /> : null}
          </div>
        </section>
      </main>
    </div>
  );
}

function Message({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <>
      <h2 data-step tabIndex={-1}>{title}</h2>
      <p className="ba-g" style={{ marginTop: 10 }}>{body}</p>
      <div className="ba-go"><Help className="btn">Message us on WhatsApp</Help>{children}</div>
    </>
  );
}

/** A start time on the page. `booked` means another call holds it, so it shows but can't be picked. */
type Slot = { start: string; booked: boolean };
const daysOf = (slots: Slot[] | null) => [...new Set(slots?.map((s) => dayKey(s.start)))];
type PickProps = { old: AdsCall | null; onDown: () => void; onUnsure: () => void; onBack: () => void; onBooked: (b: AdsCall) => void };
function Pick({ old, onDown, onUnsure, onBack, onBooked }: PickProps) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [next, setNext] = useState<string | null>(null); // the first month we haven't read yet
  const [page, setPage] = useState(0);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(true);
  const sending = useRef(false);
  const router = useRouter();

  /** Reads months until there are enough days to fill the screen and a free time, or none are left to read. */
  const read = useCallback(async (have: Slot[], month: string | null, days: number) => {
    try {
      while (month && (daysOf(have).length < days || have.every((s) => s.booked))) {
        const res = await fetch(`/api/booking?type=ads&month=${month}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const { times, booked = [] } = (await res.json()) as { times: string[]; booked?: string[] };
        have = [...have, ...[...times.map((start) => ({ start, booked: false })), ...booked.map((start) => ({ start, booked: true }))].sort((a, b) => a.start.localeCompare(b.start))];
        month = month < addMonths(thisMonth(), MONTHS_AHEAD) ? addMonths(month, 1) : null;
      }
      setSlots(have);
      setNext(month);
      return have;
    } catch {
      onDown();
      return null;
    } finally {
      setReading(false);
    }
  }, [onDown]);
  /** Opens the first day on this screen that still has a free time. */
  const firstDay = (have: Slot[] | null, p: number) => {
    const seen = daysOf(have).slice(p * SHOWN, (p + 1) * SHOWN);
    setDay(seen.find((d) => have?.some((s) => !s.booked && dayKey(s.start) === d)) ?? seen[0] ?? "");
  };
  useEffect(() => {
    let live = true;
    read([], thisMonth(), SHOWN + 1).then((have) => live && firstDay(have, 0));
    return () => void (live = false);
  }, [read]);

  const days = daysOf(slots), free = new Set(slots?.filter((s) => !s.booked).map((s) => dayKey(s.start)));
  const seen = days.slice(page * SHOWN, (page + 1) * SHOWN);
  const months = [...new Set(seen.map((d) => monthName(d.slice(0, 7))))];
  const more = days.length > (page + 1) * SHOWN || !!next;
  async function turn(by: number) {
    const to = page + by;
    setReading(true);
    const have = await read(slots ?? [], by > 0 ? next : null, (to + 1) * SHOWN + 1);
    if (by < 0) setNext(next);
    if (!have) return;
    if (daysOf(have).length <= to * SHOWN) return; // nothing later to show
    setPage(to);
    setTime("");
    firstDay(have, to);
  }
  async function go() {
    if (sending.current) return;
    if (!time) return setNotice("Pick a time first.");
    if (time === old?.start) return onBack();
    sending.current = true;
    setBusy(true);
    setNotice("");
    let said: { booked?: AdsCall; made?: boolean; error?: string } = {};
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch("/api/hospital-ads/booking", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ start: time, zone, move: !!old }) });
      said = await res.json();
    } catch {
      said = { error: "unsure" }; // the connection dropped, so we can't tell
    }
    if (said.error === "unsure") {
      const now = await fetch("/api/hospital-ads/booking", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (now?.booked?.start === time) said = { booked: now.booked, made: true };
    }
    if (said.booked) {
      if (said.made && !old) tellMeta("Schedule");
      return onBooked(said.booked);
    }
    sending.current = false;
    setBusy(false);
    if (said.error === "taken") {
      setTime("");
      setPage(0);
      setReading(true);
      const have = await read([], thisMonth(), SHOWN + 1);
      if (have && !have.some((s) => !s.booked && dayKey(s.start) === day)) firstDay(have, 0);
      else if (have) setPage(Math.floor(daysOf(have).indexOf(day) / SHOWN));
      setNotice("Someone just took that time. Please pick another one.");
    } else if (said.error === "details") router.push("/hospital-ads#audit-form");
    else if (said.error === "unsure") onUnsure();
    else onDown();
  }

  return (
    <>
      <p className="ba-last">{old ? "Change the time" : "Last step"}</p>
      <h2 data-step tabIndex={-1}>When can we call?</h2>
      {old ? <p className="ba-g" style={{ marginTop: 8 }}>Your call is on {longDate(old.start)}, {clock(old.start)}. It stays until you book another time.</p> : null}
      {notice ? <p className="notice" role="alert"><Icon d={PATHS.warn} />{notice}</p> : null}
      <div className="ba-month">
        <p role="status">{!slots ? "Reading our calendar" : free.size ? months.join(" and ") : "No free times right now"}</p>
        {seen.length && (page > 0 || more) ? <span><button type="button" className="ba-link" disabled={!page || reading} onClick={() => turn(-1)}>Earlier</button><button type="button" className="ba-link" disabled={!more || reading} onClick={() => turn(1)}>Later days</button></span> : null}
      </div>
      <div className="ba-grid days" aria-busy={reading}>
        {seen.map((d) => {
          const [w, date] = dayName(`${d}T06:00:00Z`).split(", ");
          const full = !free.has(d);
          return <button key={d} type="button" className={full ? "full" : undefined} aria-pressed={d === day} aria-label={`${w} ${date}${full ? ", fully booked" : ""}`} onClick={() => { setDay(d); setTime(""); setNotice(""); }}>{w}<b>{+d.slice(8)}</b>{full ? <small>Full</small> : null}</button>;
        })}
      </div>
      {seen.length && day ? (
        <>
          <p className="ba-time" id="ba-times">{longDate(`${day}T06:00:00Z`)}, Chennai time</p>
          <div className="ba-grid" role="group" aria-labelledby="ba-times">
            {slots!.filter((s) => dayKey(s.start) === day).map(({ start: t, booked }) => booked
              ? <button key={t} type="button" disabled>{clock(t)}<small>{t === old?.start ? "Your time" : "Booked"}</small></button>
              : <button key={t} type="button" aria-pressed={t === time} onClick={() => { setTime(t); setNotice(""); }}>{clock(t)}</button>)}
          </div>
        </>
      ) : null}
      <div className="ba-go">
        {free.size ? <button type="button" className="btn" aria-disabled={busy || undefined} onClick={go}>{busy ? "Booking your call" : "Book this time"}</button> : slots ? <Help className="btn">Message us on WhatsApp</Help> : null}
        {old ? <button type="button" className="ba-link" disabled={busy} onClick={onBack}>Go back</button> : <Link className="ba-link" href="/hospital-ads#audit-form">Go back</Link>}
      </div>
    </>
  );
}

function Done({ call, setCall, onMove }: { call: AdsCall; setCall: (c: AdsCall) => void; onMove: () => void }) {
  const complete = call.emailed && (!call.meet || !!call.join);
  useEffect(() => {
    if (complete) return;
    // The email and the meeting link can take a moment. A few looks, then we leave it.
    const looks = [2_000, 5_000, 10_000, 20_000].map((ms) => setTimeout(async () => {
      const now = await fetch("/api/hospital-ads/booking", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (now?.booked?.start === call.start) setCall(now.booked);
    }, ms));
    return () => looks.forEach(clearTimeout);
  }, [complete, call.start, setCall]);
  return (
    <>
      <h2 data-step tabIndex={-1}>See you on {longDate(call.start)}</h2>
      <p className="ba-g" style={{ marginTop: 8 }} role="status">{call.emailed ? "We’ve emailed you the details." : ""}</p>
      <dl className="ba-rows">
        <div><dt>When</dt><dd>{longDate(call.start)}, {clock(call.start)}</dd></div>
        {call.meet ? <div><dt>Where</dt><dd>Google Meet</dd></div> : null}
        {call.join ? <div><dt>Meeting link</dt><dd><a href={call.join} target="_blank" rel="noopener">{call.join.replace(/^https:\/\//, "")}</a></dd></div> : null}
        {call.who ? <div><dt>You’ll meet</dt><dd>{call.who}</dd></div> : null}
      </dl>
      <div className="ba-ready">
        <h2>Keep these ready</h2>
        <ol><li>Your ad account, open on a laptop you can share</li><li>Last month’s ad spend</li><li>How many enquired, booked and walked in</li></ol>
        <p className="ba-g">A guess is fine. Please don’t send patient names or passwords.</p>
      </div>
      <div className="ba-go">
        <a className="btn" href={googleCalendarLink({ start: call.start, end: call.end, ...CALENDAR_WORDS(call.join) })} target="_blank" rel="noopener">Add to my calendar</a>
        <a className="ba-link" href="/api/booking/calendar?type=ads" download="invictus-ads-audit.ics">Apple or Outlook calendar</a>
        {call.canMove ? <button type="button" className="ba-link" onClick={onMove}>Change the time</button> : null}
      </div>
    </>
  );
}
