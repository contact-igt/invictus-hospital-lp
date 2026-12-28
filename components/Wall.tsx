"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { INDUSTRY_KEYS } from "@/lib/industries";
import { WALL } from "@/lib/sites";
import { useLanding } from "./Landing";

const STEP = 360 / WALL.length;
const mod = (n: number) => ((n % WALL.length) + WALL.length) % WALL.length;
/** Cards between `card` and the front, going the short way round. */
const distance = (card: number, turn: number) => Math.min(mod(card - turn), mod(turn - card));

export function Wall() {
  const { industry, picks } = useLanding();
  const first = INDUSTRY_KEYS.indexOf(industry);
  const [turn, setTurn] = useState(first); // keeps counting past 10, so the ring never spins back the long way
  const [start] = useState(first);
  const [all, setAll] = useState(false); // the hidden cards' pictures wait until someone uses the wall
  const wall = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; at: number; dx: number; speed: number } | null>(null);

  useEffect(() => {
    if (!picks) return;
    setAll(true);
    setTurn((from) => {
      const ahead = mod(INDUSTRY_KEYS.indexOf(industry) - from);
      return from + (ahead > WALL.length / 2 ? ahead - WALL.length : ahead);
    });
  }, [industry, picks]);

  /** How far the front card moves per pixel, so it stays under the finger. */
  const perPixel = () => {
    const r = (wall.current?.offsetHeight ?? 352) / 352;
    return 0.117 / r / STEP;
  };
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    setAll(true);
    drag.current = { x: e.clientX, at: e.timeStamp, dx: 0, speed: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !ring.current) return;
    const dx = e.clientX - d.x;
    d.speed = (dx - d.dx) / Math.max(1, e.timeStamp - d.at);
    d.dx = dx;
    d.at = e.timeStamp;
    ring.current.style.transition = "none";
    ring.current.style.setProperty("--a", `${-STEP * (turn + dx * perPixel())}deg`);
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !ring.current) return;
    const flick = e.type === "pointerup" && e.timeStamp - d.at < 80 ? d.speed * 160 : 0;
    const to = Math.round(turn + (d.dx + flick) * perPixel());
    ring.current.style.transition = "";
    ring.current.style.setProperty("--a", `${-STEP * to}deg`);
    setTurn(to);
  };

  return (
    <div className="wall" ref={wall} onPointerEnter={() => setAll(true)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="ring" ref={ring} style={{ "--a": `${-STEP * turn}deg` } as React.CSSProperties}>
        {WALL.map((c, i) => {
          const near = distance(i, start);
          const isFront = mod(turn) === i;
          return (
            <div className={`card${isFront ? " is-front" : ""}${c.scrollHeight ? " is-scroll" : ""}`} key={c.image} aria-hidden={distance(i, turn) > 2} style={{ transform: `rotateY(${i * STEP}deg) translateZ(calc(-640 * var(--r)))` }}>
              <div className="card-bar">
                <i /><i /><i /><span>{c.label}</span>
                {c.url ? (
                  <a className="card-link" href={c.url} target="_blank" rel="noopener noreferrer" tabIndex={isFront ? 0 : -1} onPointerDown={(e) => e.stopPropagation()}>
                    {c.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗
                  </a>
                ) : null}
              </div>
              <div className={`card-pic${c.scrollHeight ? " card-pic-scroll" : ""}`}>
                {near <= 2 || all ? (
                  <Image
                    className={c.scrollHeight ? "wall-roll" : undefined}
                    src={`/images/${c.image}.webp`}
                    alt={c.sample ? "Sample website design" : c.label}
                    width={1000}
                    height={c.scrollHeight ?? 626}
                    sizes="(max-width: 720px) 240px, (max-width: 1000px) 280px, 392px"
                    draggable={false}
                    preload={near <= 1}
                    loading={near <= 1 ? undefined : all ? "eager" : "lazy"}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
