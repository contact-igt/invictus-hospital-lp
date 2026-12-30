"use client";
import Image from "next/image";
import { useState } from "react";
import { VIDEO } from "@/lib/hospital-ads";
import { Icon, PATHS } from "../Icons";

/** Shown only when lib/hospital-ads.ts has a video. The film itself loads on tap. */
export function Video() {
  const [on, setOn] = useState(false);
  if (!VIDEO) return null;
  const { src, poster, captions, title } = VIDEO;
  return (
    <div className="ha-video">
      {on ? (
        <video src={src} poster={poster} controls autoPlay playsInline aria-label={title} crossOrigin={/^https?:/.test(src + captions) ? "anonymous" : undefined}><track kind="captions" src={captions} srcLang="en" label="English" default /></video>
      ) : (
        <button type="button" onClick={() => setOn(true)} aria-label={`Play: ${title}`}>
          <Image src={poster} alt="" fill sizes="(max-width: 960px) 100vw, 560px" unoptimized={/^https?:/.test(poster)} />
          <span><Icon d={PATHS.play} size={30} /></span>
        </button>
      )}
    </div>
  );
}
