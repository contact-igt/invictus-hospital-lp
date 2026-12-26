"use client";
import { useState } from "react";

/** The page as it looks today, or an honest note when no picture could be taken. */
export function RealPicture({ src, url, alt }: { src: string; url: string; alt: string }) {
  const [state, setState] = useState<"wait" | "ok" | "none">("wait");
  return (
    <>
      {state === "ok" ? null : <div className="no-pic"><b>{state === "wait" ? "Taking a picture of the page" : "No picture of this page"}</b>{state === "none" && url ? <a href={url} target="_blank" rel="noopener noreferrer">Open it to show it live</a> : null}</div>}
      {/* A plain img: this comes from our own team-only address, so the public image service must not touch it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} hidden={state !== "ok"} ref={(el) => { if (el?.complete && state === "wait") setState(el.naturalWidth ? "ok" : "none"); }} onLoad={() => setState("ok")} onError={() => setState("none")} />
    </>
  );
}
