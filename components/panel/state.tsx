"use client";
// What every screen shares: the leads, the settings, the open drawer and the message at the bottom.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { waLink, type Change, type LeadType, type Row, type Settings } from "@/lib/crm";
import type { Connections, Snapshot } from "@/lib/snapshot";

export type Drawer =
  | { k: "call"; lead?: string; call?: string; day?: string; time?: string }
  | { k: "cancel"; lead: string; call: string }
  | { k: "won"; lead: string }
  /** With `call`, the next step is booking a call for the new lead, at the time that was already picked. */
  | { k: "add"; call?: { day?: string; time?: string } } | { k: "mate" } | { k: "mate-email"; name: string } | { k: "me" }
  | { k: "connect"; what: "mail" | "calendly" | "google" | "store" };
type Toast = { text: string; undo?: { lead: string; id: string }; link?: { text: string; href: string; done: () => void }; bad?: boolean };
export type Answer = { ok: boolean; error?: string; newer?: boolean; field?: string; same?: { id: string; name: string }; added?: string; undo?: { lead: string; id: string } };

type Panel = {
  rows: Row[]; settings: Settings; me: string | null; conn: Connections; now: number;
  drawer: Drawer | null; open: (d: Drawer) => void; shut: () => void;
  send: (body: object) => Promise<Answer>;
  /** Saves a change and shows "Undo". */
  make: (lead: string, change: Change, said: string) => Promise<Answer>;
  say: (t: Toast | string) => void;
  list: { text: string; filter: string; time: string }; setList: (l: { text: string; filter: string; time: string }) => void;
  /** Website checks, ads audits or, when empty, both. */
  kind: LeadType | ""; setKind: (k: LeadType | "") => void;
  /** What someone is typing. It lives here, so new data never replaces it. */
  drafts: Record<string, string>; draft: (key: string, text: string | undefined) => void;
};
const Shared = createContext<Panel | null>(null);
export const usePanel = () => useContext(Shared)!;
const SHOW = 6_000;

export function PanelState({ first, at, children }: { first: Snapshot; at: number; children: React.ReactNode }) {
  const [data, setData] = useState(first);
  const [now, setNow] = useState(at);
  const [drawer, setDrawer] = useState<Drawer | null>(first.me ? null : { k: "me" });
  const [toast, setToast] = useState<Toast | null>(null);
  const [list, setList] = useState({ text: "", filter: "All", time: "" });
  const [kind, setKind] = useState<LeadType | "">("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const tag = useRef(first.tag), sending = useRef(0), sent = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const take = useCallback((s: Snapshot | undefined) => {
    if (!s) return;
    tag.current = s.tag;
    setData(s);
    setNow(Date.now());
  }, []);
  const say = useCallback((t: Toast | string) => {
    const next = typeof t === "string" ? { text: t } : t;
    clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => setToast(null), next.link ? 20_000 : next.bad ? 10_000 : SHOW);
  }, []);

  // New data every minute while someone is looking. An answer that is older than a change made here is dropped.
  useEffect(() => {
    const look = async () => {
      setNow(Date.now());
      if (document.visibilityState !== "visible" || sending.current) return;
      const mine = sent.current;
      const res = await fetch(`/api/team/panel?have=${tag.current}`, { cache: "no-store" }).catch(() => null);
      if (res?.status === 401) return location.reload();
      const got = res?.ok ? await res.json().catch(() => null) : null;
      if (got && !got.same && !sending.current && mine === sent.current) take(got);
    };
    const soon = setTimeout(look, 3_000), often = setInterval(look, 60_000);
    addEventListener("focus", look);
    return () => (clearTimeout(soon), clearInterval(often), removeEventListener("focus", look));
  }, [take]);

  const send = useCallback(async (body: object): Promise<Answer> => {
    sending.current++;
    sent.current++;
    try {
      const res = await fetch("/api/team/panel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 401) location.reload();
      const got = await res.json().catch(() => ({}));
      take(got.snapshot);
      return { ...got, ok: res.ok, error: res.ok ? undefined : got.error };
    } catch {
      return { ok: false, error: "No connection. Check your internet and try again." };
    } finally {
      sending.current--;
    }
  }, [take]);

  const make = useCallback(async (lead: string, change: Change, said: string) => {
    say("Saving…");
    const got = await send({ do: "change", id: lead, change });
    if (!got.ok) {
      setToast(null);
      return got;
    }
    say({ text: said, undo: got.undo });
    // Once "Undo" is gone the server carries it out. Then say how that went.
    setTimeout(async () => {
      const res = await fetch("/api/team/panel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "settle", id: lead, pending: got.undo!.id }) }).then((r) => r.json(), () => null);
      if (!res?.snapshot) return;
      const s = res.snapshot as Snapshot;
      take(s);
      const row = s.rows.find((r) => r.id === lead);
      const tell = row?.calls.find((c) => c.tell && !row.pending);
      if (row?.failed) say({ text: row.failed.text, bad: true });
      else if (tell && "tell" in change && change.tell) say({ text: `${said}.`, link: { text: `Send ${row!.lead.name} the message`, href: waLink(row!.lead.phone, tell.tell), done: () => void send({ do: "told", id: lead, call: tell.id }) } });
    }, SHOW + 1_300);
    return got;
  }, [say, send, take]);

  const undo = async () => {
    const u = toast?.undo;
    if (!u) return;
    say("Undoing…");
    const got = await send({ do: "undo", id: u.lead, pending: u.id });
    say(got.ok ? "Undone. Nothing was sent." : { text: got.error ?? "That didn’t work.", bad: true });
  };

  // The button that opened the drawer gets the keyboard back when it closes.
  const from = useRef<HTMLElement | null>(null);
  const open = useCallback((d: Drawer) => {
    if (!document.querySelector("dialog.p-ov[open]")) from.current = document.activeElement as HTMLElement;
    setToast((t) => (t?.link ? t : null));
    setDrawer(d);
  }, []);
  const shut = useCallback(() => {
    setDrawer(null);
    setTimeout(() => from.current?.isConnected && from.current.focus({ preventScroll: true }));
  }, []);
  const draft = useCallback((key: string, text: string | undefined) => setDrafts(({ [key]: _, ...rest }) => (text === undefined ? rest : { ...rest, [key]: text })), []);

  const value = useMemo<Panel>(() => ({ rows: data.rows, settings: data.settings, me: data.me, conn: data.conn, now, drawer, open, shut, send, make, say, list, setList, kind, setKind, drafts, draft }), [data, now, drawer, open, shut, send, make, say, list, kind, drafts, draft]);
  return (
    <Shared value={value}>
      {children}
      <div role="status" className={toast ? "p-to" : ""}>
        {toast ? (
          <>
            <span>{toast.text}</span>
            {toast.undo ? <button type="button" onClick={undo}>Undo</button> : null}
            {toast.link ? <a href={toast.link.href} target="_blank" rel="noopener" onClick={() => (toast.link!.done(), setToast(null))}>{toast.link.text}</a> : null}
            {toast.link || toast.bad ? <button type="button" aria-label="Close" onClick={() => setToast(null)}>✕</button> : null}
          </>
        ) : null}
      </div>
    </Shared>
  );
}
