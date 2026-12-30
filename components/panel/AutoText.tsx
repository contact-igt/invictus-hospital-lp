"use client";
import { useEffect, useId, useRef, useState } from "react";
import { usePanel } from "./state";

type Props = { draftKey: string; label: string; value: string; body: (typed: string) => object; rows?: number; placeholder?: string; hint?: string; numeric?: boolean; most?: number };
/** Saves by itself a moment after the last letter. New data never replaces what is being typed. */
export function AutoText({ draftKey: key, label, value, body, rows = 3, placeholder, hint, numeric, most = 4000 }: Props) {
  const { send, drafts, draft } = usePanel();
  const typed = drafts[key], id = useId();
  const [said, setSaid] = useState("");
  const newest = useRef(typed), make = useRef(body);
  useEffect(() => {
    newest.current = typed;
    make.current = body;
  });
  useEffect(() => {
    if (typed === undefined) return;
    const timer = setTimeout(async () => {
      setSaid("Saving…");
      const got = await send(make.current(typed));
      if (got.ok && newest.current === typed) draft(key, undefined);
      setSaid(got.ok ? "Saved" : `Not saved. ${got.error ?? ""}`);
    }, 900);
    return () => clearTimeout(timer);
  }, [typed, key, send, draft]);
  const box = { className: "p-in", id, placeholder, maxLength: most, value: typed ?? value, "aria-describedby": hint ? `${id}-h` : undefined, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => (draft(key, e.target.value), setSaid("")) };
  return (
    <>
      <label htmlFor={id} style={{ display: "block", fontWeight: 700, margin: "18px 0 8px" }}>{label}<span className="p-mu p-sm" role="status" style={{ marginLeft: 10, fontWeight: 500 }}>{said}</span></label>
      {numeric ? <input {...box} inputMode="numeric" autoComplete="off" /> : <textarea {...box} rows={rows} />}
      {hint ? <p className="p-mu p-sm" id={`${id}-h`} style={{ marginTop: 5 }}>{hint}</p> : null}
    </>
  );
}
