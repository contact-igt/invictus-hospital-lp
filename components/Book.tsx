"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Booked } from "@/app/api/booking/route";
import { addMonths, CHENNAI, clock, dayKey, dayName, fullTime, monthDays, monthName } from "@/lib/times";
import { whatsappLink } from "@/lib/whatsapp";
import { askedOnWhatsapp, DetailsForm, trackLead, type Problem } from "./DetailsForm";
import { Icon, PATHS } from "./Icons";

type Who = { name: string; hospital: string; phone: string; email: string };
type Props = { who: Who | null; checked: boolean; done: { booking: Booked | null } | null; ready: boolean; widget: string | null; onWhatsapp: boolean };
type Step = "details" | "pick" | "confirm" | "booked" | "widget" | "message";

const MONTHS_AHEAD = 3;
const thisMonth = () => dayKey(new Date().toISOString()).slice(0, 7);
const showPhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2");

export function Book(props: Props) {
  const later: Step = props.ready ? "pick" : "widget";
  const [who, setWho] = useState(props.who);
  const [step, setStep] = useState<Step>(props.done ? "booked" : props.who ? later : "details");
  const [booking, setBooking] = useState(props.done?.booking ?? null);
  const [time, setTime] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [zone, setZone] = useState(CHENNAI);
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || CHENNAI), []);
  useEffect(() => {
    // After the first screen, take the reader to the new step's heading.
    if (moved.current) box.current?.querySelector<HTMLElement>("[data-step]")?.focus();
    moved.current = true;
  }, [step]);
  /** The visitor's own time, only when their clock differs from Chennai's at that moment. */
  const own = useCallback((iso: string) => (fullTime(iso, zone) === fullTime(iso) ? "" : dayName(iso, zone) === dayName(iso) ? clock(iso, zone) : fullTime(iso, zone)), [zone]);

  return (
    <div ref={box} className="bk-box">
      {step === "details" ? <Details onDone={(w, kept) => { setWho(w); setStep(kept ? later : "widget"); }} /> : null}
      {step === "pick" ? <Pick time={time} setTime={setTime} own={own} notice={notice} setNotice={setNotice} onNext={() => setStep("confirm")} onDown={() => setStep("widget")} /> : null}
      {step === "confirm" && who && time ? (
        <Confirm
          who={who} checked={props.checked} time={time} own={own(time)} zone={zone}
          onBack={() => setStep("pick")}
          onBooked={(b) => { setBooking(b); setStep("booked"); }}
          onProblem={(kind) => {
            if (kind === "taken") {
              setTime(null);
              setNotice("Someone just took that time. These are still free.");
              setStep("pick");
            } else setStep(kind === "details" ? "details" : kind === "unsure" ? "message" : "widget");
          }}
        />
      ) : null}
      {step === "booked" ? <Done booking={booking} own={booking ? own(booking.start) : ""} onWhatsapp={props.onWhatsapp} /> : null}
      {step === "widget" ? <Widget link={props.widget} onBooked={(b) => { setBooking(b); setStep("booked"); }} /> : null}
      {step === "message" ? <Message title="We’re not sure that went through" body="Our calendar didn’t answer in time, so your call may already be booked. Check your email, or ask us on WhatsApp before you try again." /> : null}
    </div>
  );
}

function Details({ onDone }: { onDone: (who: Who, kept: boolean) => void }) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const said = await res.json();
      if (!res.ok) return setProblem({ text: said.error, field: said.field });
      if (said.saved) trackLead();
      onDone({ name: String(body.name), hospital: String(body.hospital), phone: String(body.phone), email: String(body.email) }, said.kept);
    } catch {
      setProblem({ text: "That didn’t go through. Please try again, or message us on WhatsApp." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="b1 panel-in-page">
      <DetailsForm
        title={<><h2 data-step tabIndex={-1}>Where can we reach you?</h2><p className="quiet">Next, you pick a time. Want to see the first findings now? <a href="/#check">Run the free check</a>.</p></>}
        button="Choose a time" busy={busy} problem={problem} setProblem={setProblem} onSend={send}
      />
    </div>
  );
}

type PickProps = { time: string | null; setTime: (t: string | null) => void; own: (iso: string) => string; notice: string; setNotice: (s: string) => void; onNext: () => void; onDown: () => void };
function Pick({ time, setTime, own, notice, setNotice, onNext, onDown }: PickProps) {
  const [month, setMonth] = useState(() => (time ? dayKey(time).slice(0, 7) : thisMonth()));
  const [times, setTimes] = useState<string[] | null>(null);
  const [day, setDay] = useState(time ? dayKey(time) : "");
  const searching = useRef(!time); // moves on from a full month by itself, on opening only
  const down = useRef(onDown);
  down.current = onDown;

  useEffect(() => {
    let live = true;
    setTimes(null);
    fetch(`/api/booking?month=${month}`).then(async (res) => {
      if (!res.ok) throw new Error();
      const { times } = (await res.json()) as { times: string[] };
      if (!live) return;
      if (!times.length && searching.current && month < addMonths(thisMonth(), MONTHS_AHEAD)) return setMonth(addMonths(month, 1));
      searching.current = false;
      setTimes(times);
      setDay((d) => (times.some((t) => dayKey(t) === d) ? d : times[0] ? dayKey(times[0]) : ""));
    }).catch(() => live && down.current());
    return () => void (live = false);
  }, [month]);

  const free = new Set(times?.map((t) => dayKey(t)));
  const today = times?.filter((t) => dayKey(t) === day) ?? [];
  const turn = (by: number) => {
    searching.current = false;
    setTime(null);
    setMonth(addMonths(month, by));
  };
  return (
    <div className="bk">
      <div>
        <h2 data-step tabIndex={-1}>Pick a day</h2>
        {notice ? <p className="notice" role="alert"><Icon d={PATHS.warn} />{notice}</p> : null}
        <div className="mo">
          <div>
            <button type="button" aria-label="Previous month" disabled={month <= thisMonth()} onClick={() => turn(-1)}><Icon d="M14 6l-6 6 6 6" size={20} width={2.4} /></button>
            <p aria-live="polite">{monthName(month)}</p>
            <button type="button" aria-label="Next month" disabled={month >= addMonths(thisMonth(), MONTHS_AHEAD)} onClick={() => turn(1)}><Icon d="M10 6l6 6-6 6" size={20} width={2.4} /></button>
          </div>
          <span>Chennai time (IST)</span>
        </div>
        <div className="cl" aria-busy={!times}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="wd">{d}</span>)}
          {monthDays(month).map((d, i) =>
            d ? (
              <button key={d} type="button" className={`dy ${d === day ? "sel" : ""}`} disabled={!free.has(d)} aria-pressed={d === day} aria-label={`${+d.slice(8)} ${monthName(month).split(" ")[0]}`} onClick={() => { setDay(d); setTime(null); setNotice(""); }}>{+d.slice(8)}</button>
            ) : <span key={i} />,
          )}
        </div>
      </div>
      <div>
        <h2>Pick a time</h2>
        <p className="tm-day" role="status">{!times ? "Reading our calendar" : day ? dayName(`${day}T06:00:00Z`) : `No free times in ${monthName(month).split(" ")[0]}`}</p>
        <div className="tms">
          {today.map((t) => {
            const mine = own(t);
            return <button key={t} type="button" className="sl" aria-pressed={t === time} onClick={() => { setTime(t); setNotice(""); }}>{clock(t)}{mine ? <small>{mine} your time</small> : null}</button>;
          })}
        </div>
        <button type="button" className="btn panel-btn bk-go" disabled={!time} onClick={onNext}>Continue</button>
      </div>
    </div>
  );
}

type ConfirmProps = { who: Who; checked: boolean; time: string; own: string; zone: string; onBack: () => void; onBooked: (b: Booked) => void; onProblem: (kind: string) => void };
function Confirm({ who, checked, time, own, zone, onBack, onBooked, onProblem }: ConfirmProps) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/booking", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ start: time, note, zone }) });
      const said = await res.json();
      if (res.ok && said.booked) return onBooked(said.booked);
      onProblem(said.error === "busy" ? "unsure" : said.error);
    } catch {
      onProblem("unsure"); // the connection dropped, so we can't tell
    }
  }
  const rows = [["When", `${fullTime(time)}${own ? ` (${own} your time)` : ""}`], ["Where", "Google Meet"], ["Name", `${who.name}, ${who.hospital}`], ["WhatsApp", showPhone(who.phone)], ["Email", who.email]];
  return (
    <div className="b1">
      <h2 data-step tabIndex={-1} className="cf-h">Is this right?</h2>
      <p className="cf-lead">{checked ? "We kept your details from the check, so there’s nothing to type again." : "Please look over your details before you book."}</p>
      <dl className="cf">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <label htmlFor="q" className="cf-label">Anything you want us to look at? (optional)</label>
      <textarea id="q" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <button type="button" className="btn panel-btn green cf-go" aria-disabled={busy} onClick={go}>{busy ? "Booking your call" : "Book this call"}</button>
      <div className="cf-back"><button type="button" disabled={busy} onClick={onBack}>Change the time</button></div>
    </div>
  );
}

function Done({ booking, own, onWhatsapp }: { booking: Booked | null; own: string; onWhatsapp: boolean }) {
  const to = onWhatsapp ? "your email and WhatsApp" : "your email";
  return (
    <div className="b1 dn">
      <Image src="/images/i_calendar.webp" alt="" width={630} height={586} sizes="210px" loading="eager" />
      <h2 data-step tabIndex={-1}>You’re <em>booked</em></h2>
      {booking ? <p className="dn-when">{fullTime(booking.start)}{own ? <small>{own} your time</small> : null}</p> : null}
      <p className="dn-body">{!booking ? "Calendly has sent the time and joining details to your email." : booking.meet ? `The Google Meet link is on its way to ${to}.` : `The joining details are on their way to ${to}.`}</p>
      {booking ? (
        <div className="fan-go dn-go">
          <a className="btn" href="/api/booking/calendar" download="invictus-report-call.ics">Add to calendar</a>
          {booking.reschedule ? <a className="btn btn-soft" href={booking.reschedule} target="_blank" rel="noopener">Change the time</a> : null}
        </div>
      ) : null}
      <p className="dn-tip">Bring along whoever looks after your website. It’s easier to decide together.</p>
    </div>
  );
}

/** Calendly's own page, when we can't read the free times ourselves. If it doesn't open either, WhatsApp. */
function Widget({ link, onBooked }: { link: string | null; onBooked: (b: Booked | null) => void }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(!link);
  const booked = useRef(onBooked);
  booked.current = onBooked;
  useEffect(() => {
    if (!link) return;
    setSrc(`${link}?embed_type=Inline&embed_domain=${encodeURIComponent(location.hostname)}&hide_gdpr_banner=1`);
    // Calendly sends messages once its page works. Silence means it is blocked or down.
    const wait = setTimeout(() => setFailed(true), 15_000);
    const hear = async (e: MessageEvent) => {
      if (e.origin !== "https://calendly.com" || typeof e.data?.event !== "string" || !e.data.event.startsWith("calendly.")) return;
      clearTimeout(wait);
      setFailed(false);
      if (e.data.event !== "calendly.event_scheduled") return;
      const said = await fetch("/api/booking", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ widget: String(e.data.payload?.invitee?.uri ?? "") }) }).then((r) => r.json()).catch(() => null);
      booked.current(said?.booked ?? null);
    };
    addEventListener("message", hear);
    return () => {
      clearTimeout(wait);
      removeEventListener("message", hear);
    };
  }, [link]);
  if (failed) return <Message title="Let’s find a time on WhatsApp" body="Our calendar isn’t opening right now. Send us a message and we’ll agree a time with you." />;
  return (
    <div className="wg">
      <h2 data-step tabIndex={-1}>Pick a time</h2>
      {src ? <iframe src={src} title="Calendly booking page" /> : null}
      <a className="ask" href={whatsappLink(ASK)} target="_blank" rel="noopener" onClick={askedOnWhatsapp}>Ask on WhatsApp instead</a>
    </div>
  );
}

const ASK = "Hello Invictus, I’d like to book my free 30-minute website report call. Which times are free?";
function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="b1 dn">
      <h2 data-step tabIndex={-1} className="cf-h">{title}</h2>
      <p className="dn-body">{body}</p>
      <a className="btn panel-btn green" href={whatsappLink(ASK)} target="_blank" rel="noopener" onClick={askedOnWhatsapp}>Message us on WhatsApp</a>
    </div>
  );
}
