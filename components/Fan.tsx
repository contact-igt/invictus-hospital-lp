"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { whatsappLink } from "@/lib/whatsapp";
import { DoctorCard } from "./DoctorCard";
import { Icon, PATHS } from "./Icons";
import { focusForm, useLanding } from "./Landing";

const CARDS = [
  { a: "New website", b: "or a redesign", look: "green", object: "laptop", w: 919, h: 800, today: "Looks old, hard to use on a phone", after: "Clean pages, designed for phones first" },
  { a: "Landing pages", b: "for one offer", look: "amber", object: "plane", w: 864, h: 725, today: "Ads open your homepage", after: "Ads open one page about that offer" },
  { a: "Buttons", b: "and forms", look: "white", object: "button", w: 854, h: 811, today: "The chat button opens an error page", after: "One tap opens your WhatsApp" },
  { a: "Basic SEO", b: "on every page", look: "ink", object: "steps", w: 855, h: 784, today: "The same title on every page", after: "Each page has its own title and description" },
  { a: "Google", b: "Business Profile", look: "mint", object: "pin", w: 619, h: 853, today: "Old timings and no photos", after: "The right timings, photos and services" },
  { a: "Blog", b: "with articles", look: "white", object: "note", w: 673, h: 912, today: "The newest post is from 2022", after: "Fresh articles, on a plan you agree" },
  { a: "Backlinks", b: "and PR", look: "green", object: "horn", w: 847, h: 861, today: "Few other websites mention you", after: "Directory listings and paid media articles" },
  { a: "Privacy", b: "and wording", look: "amber", object: "shield", w: 662, h: 836, today: "No privacy policy or consent box", after: "Policy page, consent and a wording review" },
];
const N = CARDS.length;

export function Fan() {
  const { industry } = useLanding();
  const [front, setFront] = useState(0);
  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  const move = (by: number) => setFront((f) => (f + by + N) % N);
  const card = CARDS[front];

  return (
    <>
      <div className="fan-head">
        <h2>Want it fixed? <em>We can do that</em></h2>
        <p>Tap a card to see what changes.</p>
      </div>
      <div
        className="deck"
        onPointerDown={(e) => {
          from.current = e.clientX;
          swiped.current = false;
        }}
        onPointerMove={(e) => {
          if (from.current === null || Math.abs(e.clientX - from.current) < 45) return;
          move(e.clientX < from.current ? 1 : -1);
          from.current = null;
          swiped.current = true; // so letting go doesn't also count as a tap
        }}
        onPointerUp={() => void (from.current = null)}
        onPointerCancel={() => void (from.current = null)}
      >
        {CARDS.map((c, i) => {
          const o = ((i - front + N + 4) % N) - 4;
          const place = o === 0 ? "p0" : Math.abs(o) > 3 ? "px" : `${o > 0 ? "p" : "m"}${Math.abs(o)}`;
          return (
            <button key={c.a} type="button" className={`fc ${place} look-${c.look}`} aria-label={`${c.a} ${c.b}`} aria-pressed={o === 0} tabIndex={place === "px" ? -1 : 0} aria-hidden={place === "px" || undefined} onClick={() => !swiped.current && setFront(i)}>
              <span className="ft">{c.a}<br /><span>{c.b}</span></span>
              <Image src={`/images/o_${c.object}.webp`} alt="" width={c.w} height={c.h} sizes="234px" className={`fo f-${c.object}`} draggable={false} />
            </button>
          );
        })}
      </div>
      <div className="fr">
        <button type="button" className="rb" aria-label="Previous" onClick={() => move(-1)}><Icon d={PATHS.back} size={24} width={2.4} /></button>
        <div className="ftx" role="status">
          <div><span className="ftx-tag">Today</span><p>{card.today}</p></div>
          <div><span className="ftx-tag after">After we fix it</span><p>{card.after}</p></div>
        </div>
        <button type="button" className="rb" aria-label="Next" onClick={() => move(1)}><Icon d={PATHS.next} size={24} width={2.4} /></button>
      </div>
      <div className="fan-go">
        <a className="btn" href="#check" onClick={focusForm}>Check my website free</a>
        <a className="btn btn-white" href={whatsappLink("Hello Invictus, I’d like to talk about my website.")}>Talk to sales</a>
      </div>
      {industry === "health" ? <DoctorCard className="dr-main" /> : null}
    </>
  );
}
