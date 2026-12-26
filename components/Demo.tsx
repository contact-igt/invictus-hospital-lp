"use client";
import Image from "next/image";
import { useState } from "react";
import { Icon, PATHS } from "./Icons";
import { useTabs } from "./Landing";
import { Sky } from "./Sky";

const STEPS = [
  ["Enter your website", "No login. We read the pages any visitor can see."],
  ["See what’s broken", "The first findings show on your screen, free."],
  ["Walk through it with us", "Book a 30-minute call and see the full report."],
  ["Fix it your way", "Give the list to your own team, or let us do it."],
];
const KEYS = ["0", "1", "2", "3"] as const;
const PROBLEMS = [
  { title: "This button opens an error page", where: "Homepage and 3 more pages", fix: true, left: "12%", top: "66%" },
  { title: "The contact form asks for no consent", where: "Contact page", fix: false, left: "88%", top: "8%" },
  { title: "This page has no description for Google", where: "Homepage", fix: true, left: "46%", top: "36%" },
];
const SLOTS = ["Mon, 4:00 pm", "Tue, 11:30 am", "Wed, 5:30 pm"];
const LIST: [string, boolean][] = [["Chat button, 4 pages", true], ["Page descriptions, 6 pages", true], ["Consent box, contact form", false], ["Newest blog post is from 2022", false]];
const SIZES = "(max-width: 720px) 90vw, 544px";

const Tag = ({ fix }: { fix: boolean }) => <span className={`tag ${fix ? "fix" : "check"}`}>{fix ? "Fix now" : "Review"}</span>;
const Bar = () => <div className="bw-bar"><i /><i /><i /><span>Sample website</span></div>;
const Sample = ({ alt }: { alt: string }) => <Image src="/images/s_villa.webp" alt={alt} width={1000} height={625} sizes={SIZES} />;

export function Demo() {
  const [step, setStep] = useState<(typeof KEYS)[number]>("0");
  const { list, onKeyDown } = useTabs(KEYS, step, setStep, true);
  return (
    <div className="how">
      <div role="tablist" aria-label="How it works" aria-orientation="vertical" className="hl" ref={list} onKeyDown={onKeyDown}>
        {STEPS.map(([title, body], i) => (
          <button key={title} type="button" role="tab" id={`how-${i}`} className="hs" aria-selected={step === KEYS[i]} aria-controls="how-panel" tabIndex={step === KEYS[i] ? 0 : -1} onClick={() => setStep(KEYS[i])}>
            <span className="hn">{i + 1}</span>
            <span className="ht"><span className="h1">{title}</span><span className="h2">{body}</span></span>
          </button>
        ))}
      </div>
      <div className="hst" role="tabpanel" id="how-panel" aria-labelledby={`how-${step}`}>
        <Sky className="sky-demo" />
        {step === "0" ? <Scan /> : step === "1" ? <Broken /> : step === "2" ? <Walk /> : <Fix />}
      </div>
    </div>
  );
}

function Scan() {
  return (
    <div className="sc">
      <div className="ad"><span className="ty">yourbusiness.com</span><span className="ad-go"><Icon d={PATHS.arrow} size={22} stroke="#0B1F1A" width={2.6} /></span></div>
      <div className="bw"><Bar /><div className="bw-pic"><Sample alt="Sample website being checked" /><i className="scan" /></div></div>
      <div className="cks">
        {["Buttons", "Google", "Forms", "Speed"].map((c, i) => <span className="ck" key={c} style={{ animationDelay: `${0.5 + i * 0.35}s` }}><Icon d={PATHS.tick} size={18} stroke="#007A58" width={3} />{c}</span>)}
      </div>
    </div>
  );
}

function Broken() {
  const [at, setAt] = useState(0);
  const p = PROBLEMS[at];
  return (
    <div className="sc">
      <div className="bw">
        <Bar />
        <div className="bw-pic">
          <Sample alt="Sample website with three problems marked" />
          {PROBLEMS.map((x, i) => <button key={x.title} type="button" className={`pn ${i === at ? "sel" : ""}`} aria-pressed={i === at} aria-label={`Problem ${i + 1}: ${x.title}`} style={{ left: x.left, top: x.top }} onClick={() => setAt(i)}>{i + 1}</button>)}
        </div>
      </div>
      <div className="fd" role="status"><div><p>{p.title}</p><small>{p.where}</small></div><Tag fix={p.fix} /></div>
    </div>
  );
}

function Walk() {
  const [slot, setSlot] = useState(1);
  return (
    <div className="sc">
      <div className="lys">
        {[3, 2, 1].map((i) => <div key={i} className="ly" style={{ "--i": i } as React.CSSProperties} />)}
        <div className="ly" style={{ "--i": 0 } as React.CSSProperties}>
          <p className="ly-title">Your report, page by page</p>
          {[["What’s wrong, and on which page", "#FFB92E"], ["How it can look instead", "#52E0AC"], ["One clear price to fix it", "#007A58"]].map(([t, c]) => <p className="ly-row" key={t}><i style={{ background: c }} />{t}</p>)}
        </div>
      </div>
      <div className="pk3">
        <p className="pk3-title">Pick a time</p>
        <div className="sls">{SLOTS.map((t, i) => <button key={t} type="button" className="sl" aria-pressed={i === slot} onClick={() => setSlot(i)}>{t}</button>)}</div>
        <p className="pk3-said" role="status">{SLOTS[slot]}. We’ll see you there.</p>
      </div>
    </div>
  );
}

const WHO = ["us", "own"] as const;
function Fix() {
  const [who, setWho] = useState<(typeof WHO)[number]>("us");
  const [x, setX] = useState(52);
  const { list, onKeyDown } = useTabs(WHO, who, setWho);
  return (
    <div className="sc">
      <div className="sw2" role="tablist" aria-label="Who fixes it" ref={list} onKeyDown={onKeyDown}>
        {WHO.map((w) => <button key={w} type="button" role="tab" id={`who-${w}`} className="s2" aria-selected={w === who} aria-controls="who-panel" tabIndex={w === who ? 0 : -1} onClick={() => setWho(w)}>{w === "us" ? "Invictus fixes it" : "My own team"}</button>)}
      </div>
      <div role="tabpanel" id="who-panel" aria-labelledby={`who-${who}`}>
        {who === "us" ? (
          <>
            <div className="ba" style={{ "--x": `${x}%` } as React.CSSProperties}>
              <Image src="/images/before.webp" alt="Sample website before" width={1408} height={880} sizes={SIZES} />
              <Image className="af" src="/images/s_villa.webp" alt="The same website after" width={1000} height={625} sizes={SIZES} />
              <span className="tg">After</span><span className="tg tg-b">Before</span><i className="hd" />
              <input type="range" min={4} max={96} value={x} aria-label="Slide to compare before and after" aria-valuetext={`${x}% after`} onChange={(e) => setX(+e.target.value)} />
            </div>
            <p className="sc-note">Drag to compare. We show you this on the call.</p>
          </>
        ) : (
          <>
            <div className="own"><p>Your list, ready to hand over</p><ul>{LIST.map(([t, fix]) => <li key={t}>{t}<Tag fix={fix} /></li>)}</ul></div>
            <p className="sc-note">We go through it on the call, then your team takes over.</p>
          </>
        )}
      </div>
    </div>
  );
}
