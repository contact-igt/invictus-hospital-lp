"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { INDUSTRIES } from "@/lib/industries";
import { GROUPS, SITES, type GroupKey, type Site, type SiteKey } from "@/lib/sites";
import { Icon, PATHS } from "./Icons";
import { useLanding, useTabs } from "./Landing";
import { Sky } from "./Sky";

const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];

export function SitePlayer() {
  const { industry, picks } = useLanding();
  const [key, setKey] = useState<SiteKey>(INDUSTRIES[industry].site ?? "pixel");
  const [playing, setPlaying] = useState(true);
  const [inView, setInView] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const group = GROUP_KEYS.find((g) => GROUPS[g].sites.includes(key))!;
  const sites = GROUPS[group].sites;
  const groupTabs = useTabs(GROUP_KEYS, group, (g) => setKey(GROUPS[g].sites[0]));
  const siteTabs = useTabs(sites, key, setKey);
  const site = SITES[key];
  const running = playing && inView;

  useEffect(() => {
    const match = INDUSTRIES[industry].site;
    if (match) setKey(match);
  }, [industry, picks]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    const watch = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 });
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, []);

  return (
    <>
      <div role="tablist" aria-label="Choose a type of website" className="tabs3 st" ref={groupTabs.list} onKeyDown={groupTabs.onKeyDown}>
        {GROUP_KEYS.map((g) => (
          <button key={g} type="button" role="tab" id={`group-${g}`} className="t3" aria-selected={g === group} aria-controls="group-panel" tabIndex={g === group ? 0 : -1} onClick={() => setKey(GROUPS[g].sites[0])}>{GROUPS[g].tab}</button>
        ))}
      </div>
      <div className={`stage ${running ? "on" : "off"}`} ref={stage} role="tabpanel" id="group-panel" aria-labelledby={`group-${group}`}>
        <Sky className="sky-stage" />
        <div className="stage-top">
          <div className="sw">
            <div role="tablist" aria-label="Choose a website" className="srow" ref={siteTabs.list} onKeyDown={siteTabs.onKeyDown}>
              {sites.map((s) => (
                <button key={s} type="button" role="tab" id={`site-${s}`} className="sb" aria-selected={s === key} aria-controls="site-panel" tabIndex={s === key ? 0 : -1} onClick={() => setKey(s)}>{SITES[s].tab}</button>
              ))}
            </div>
          </div>
          <button type="button" className="play" onClick={() => setPlaying((p) => !p)}>
            <Icon d={playing ? PATHS.pause : PATHS.play} size={20} width={playing ? 3 : 2.4} />
            {playing ? "Pause" : "Play"}
          </button>
        </div>
        {/* The key restarts both screens together, and leaves only the chosen site's two pictures or videos on the page. */}
        <div role="tabpanel" id="site-panel" aria-labelledby={`site-${key}`} key={key}>
          <div className="show">
            <div className="brow">
              <div className="brow-bar"><i /><i /><i /><div className="addr">{site.address}</div></div>
              <div className="scr"><Screen name={key} site={site} phone={false} running={running} /></div>
            </div>
            <div className="phn"><div className="scr"><Screen name={key} site={site} phone running={running} /></div></div>
          </div>
          <div className="cap">
            <div><h3>{site.name}</h3><p>{site.about}</p></div>
            {site.url ? <a className="vis" href={site.url} target="_blank" rel="noopener">Visit website <Icon d={PATHS.out} size={18} width={2.4} /></a> : null}
          </div>
        </div>
      </div>
    </>
  );
}

function Screen({ name, site, phone, running }: { name: SiteKey; site: Site; phone: boolean; running: boolean }) {
  const side = phone ? "m" : "d";
  const on = phone ? "on a phone" : "on a computer";
  if (site.tall) {
    return <Image className="roll" src={`/images/${side}_${name}.webp`} alt={`${site.name} website ${on}`} width={phone ? 485 : 1375} height={site.tall[phone ? 1 : 0]} sizes={phone ? "(max-width: 720px) 40vw, 240px" : "(max-width: 1000px) 90vw, 930px"} loading="lazy" />;
  }
  return <Video src={`/images/${side}_${name}.mp4`} poster={`/images/p_${side}.webp`} label={`${site.name} website moving as you scroll, ${on}`} running={running} />;
}

function Video({ src, poster, label, running }: { src: string; poster: string; label: string; running: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (running) ref.current?.play().catch(() => {});
    else ref.current?.pause();
  }, [running]);
  return <video ref={ref} className="vid" src={src} poster={poster} aria-label={label} muted loop playsInline preload="metadata" />;
}
