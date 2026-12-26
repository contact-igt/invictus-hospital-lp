"use client";
import { INDUSTRIES, INDUSTRY_KEYS } from "@/lib/industries";
import { Icon, PATHS } from "./Icons";
import { useLanding, useTabs } from "./Landing";
import { Wall } from "./Wall";
import { WebsiteForm } from "./WebsiteForm";

export function Hero() {
  const { industry, picks, choose, typed, setTyped } = useLanding();
  const { list, onKeyDown } = useTabs(INDUSTRY_KEYS, industry, choose);
  const t = INDUSTRIES[industry];
  const h = t.headline;
  return (
    <>
      <div className="hero-text">
        <div role="tabpanel" id="industry-panel" aria-labelledby={`industry-${industry}`}>
          <h1>{h.line1}<br />{h.before}<em>{h.accent}</em>{h.after}</h1>
          <p className="hero-lead">Enter your website and see what {t.who} run into. Free, in about a minute.</p>
        </div>
        <WebsiteForm id="check" />
        <p className="hero-note">No login. We’ll ask for your WhatsApp number and email.</p>
        <div role="tablist" aria-label="Choose your industry" className="tabs3" ref={list} onKeyDown={onKeyDown}>
          {INDUSTRY_KEYS.map((k) => (
            <button key={k} type="button" role="tab" id={`industry-${k}`} className="t3" aria-selected={k === industry} aria-controls="industry-panel" tabIndex={k === industry ? 0 : -1} onClick={() => choose(k)}>
              <Icon d={PATHS[k]} size={19} width={2.1} />
              <span>{INDUSTRIES[k].tab}</span>
            </button>
          ))}
        </div>
        {industry === "other" ? (
          <div className="typed">
            <label htmlFor="ind" className="sr">Your industry</label>
            <input id="ind" name="industry_other" type="text" placeholder="Type your industry" maxLength={200} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
        ) : null}
        <p className="sr" role="status">{picks ? `Page now shows ${t.tab}. ${h.line1} ${h.before}${h.accent}${h.after}` : ""}</p>
      </div>
      <Wall />
    </>
  );
}
