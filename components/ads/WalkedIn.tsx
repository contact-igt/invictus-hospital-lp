"use client";
import { useState } from "react";

/** 100 people and a slider. What the visitor picks is never saved or sent anywhere, and Clarity can't see it. */
export function WalkedIn() {
  const [came, setCame] = useState(20);
  return (
    <div className="ha-walk" data-clarity-mask="true">
      <div className="ha-people" aria-hidden="true">{Array.from({ length: 100 }, (_, i) => <span key={i} className={i < came ? "in" : undefined} />)}</div>
      <input type="range" min={0} max={100} step={1} value={came} autoComplete="off" onChange={(e) => setCame(Number(e.target.value))} aria-label="How many of 100 walked in" aria-valuetext={`${came} of 100 walked in`} />
      <div className="ha-two">
        <div><b>{came}</b><span>walked in</span></div>
        <div className="lost"><b>{100 - came}</b><span>never came</span></div>
      </div>
      <p className="ha-g ha-s">An example. Slide it to your own guess.</p>
    </div>
  );
}
