"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { IndustryKey } from "@/lib/industries";
import { CheckPanel } from "./CheckPanel";

type Landing = {
  industry: IndustryKey;
  /** Counts every choice, so choosing the same industry again still turns the wall back to it. */
  picks: number;
  choose: (k: IndustryKey) => void;
  /** What was typed under "Other". */
  typed: string;
  setTyped: (v: string) => void;
  website: string;
  setWebsite: (v: string) => void;
  openPanel: () => void;
};
const Context = createContext<Landing | null>(null);
export function useLanding() {
  const v = useContext(Context);
  if (!v) throw new Error("useLanding needs <Landing>");
  return v;
}

/** Holds what the sections share: the chosen industry, the website typed so far, and the step 2 panel. */
export function Landing({ initial, children }: { initial: IndustryKey; children: React.ReactNode }) {
  const [industry, setIndustry] = useState(initial);
  const [picks, setPicks] = useState(0);
  const [typed, setTyped] = useState("");
  const [website, setWebsite] = useState("");
  const [opened, setOpened] = useState(0);

  const choose = useCallback((k: IndustryKey) => {
    setIndustry(k);
    setPicks((n) => n + 1);
    // Keeps utm_source and the other ad details in the address.
    const url = new URL(location.href);
    url.searchParams.set("industry", k);
    history.replaceState(history.state, "", url);
  }, []);
  const openPanel = useCallback(() => setOpened((n) => n + 1), []);

  const value = useMemo(() => ({ industry, picks, choose, typed, setTyped, website, setWebsite, openPanel }), [industry, picks, choose, typed, website, openPanel]);
  return (
    <Context.Provider value={value}>
      {children}
      <CheckPanel opened={opened} />
    </Context.Provider>
  );
}

/** Scrolls to the first form and puts the cursor in it. */
export function focusForm(e: React.MouseEvent) {
  const input = document.querySelector<HTMLInputElement>("#check input");
  if (!input) return;
  e.preventDefault();
  input.focus({ preventScroll: true });
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("check")!.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
}

/** Arrow keys, Home and End for a row of tabs. The chosen tab is the only one in the Tab order. */
export function useTabs<K extends string>(keys: readonly K[], chosen: K, choose: (k: K) => void, vertical = false) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = list.current;
    const tab = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    // Scrolls the row only, never the page.
    if (row && tab) row.scrollLeft = tab.offsetLeft - row.clientWidth / 2 + tab.offsetWidth / 2;
  }, [chosen]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = keys.indexOf(chosen);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1, ...(vertical ? { ArrowDown: i + 1, ArrowUp: i - 1 } : {}) }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const n = (to + keys.length) % keys.length;
    choose(keys[n]);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[n]?.focus({ preventScroll: true });
  };
  return { list, onKeyDown };
}
