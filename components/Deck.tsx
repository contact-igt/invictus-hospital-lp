"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, PATHS } from "./Icons";

type Props = { id: string; slides: React.ReactNode[]; price: string; hasAfter: boolean; about: string };

/** The slides, 1440 by 810, fitted to the screen. Arrow keys, or a tap on the arrows, move between them. */
export function Deck({ id, slides, price, hasAfter, about }: Props) {
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [size, setSize] = useState(0);
  const [said, setSaid] = useState("");
  const area = useRef<HTMLDivElement>(null);
  const move = useCallback((by: number) => setAt((n) => Math.min(slides.length - 1, Math.max(0, n + by))), [slides.length]);

  useEffect(() => {
    const fit = () => setSize(Math.min(area.current!.clientWidth / 1440, area.current!.clientHeight / 810));
    const watch = new ResizeObserver(fit);
    watch.observe(area.current!);
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input")) return;
      const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      move(by);
    };
    addEventListener("keydown", key);
    return () => {
      watch.disconnect();
      removeEventListener("keydown", key);
    };
  }, [move]);

  async function save(body: object) {
    setSaid("Saving");
    const res = await fetch("/api/team", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...body }) }).catch(() => null);
    const answer = await res?.json().catch(() => null);
    setSaid(res?.ok ? "Saved" : answer?.error || "That wasn’t saved. Please try again.");
    if (res?.ok) router.refresh();
  }
  /** Made smaller here, so big screenshots save quickly. */
  async function addPicture(file: File | undefined) {
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      const scale = Math.min(1, 1400 / img.width);
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * scale), height: Math.round(Math.min(img.height, img.width * 2) * scale) });
      canvas.getContext("2d")!.drawImage(img, 0, 0, img.width * scale, img.height * scale);
      await save({ after: canvas.toDataURL("image/jpeg", 0.82) });
    } catch {
      setSaid("That file isn’t a picture we can read.");
    }
  }

  return (
    <main className="dk">
      <div className="dk-area" ref={area}>
        <div className="dk-fit" style={{ width: 1440 * size, height: 810 * size }}>
          {slides.map((s, i) => <div key={i} className="dk-slide" hidden={i !== at} style={{ transform: `scale(${size})` }} role="group" aria-label={`Slide ${i + 1} of ${slides.length}`}>{s}</div>)}
        </div>
      </div>
      <div className="dk-bar">
        <div className="dk-move">
          <button type="button" aria-label="Previous slide" disabled={at === 0} onClick={() => move(-1)}><Icon d={PATHS.back} size={22} width={2.4} /></button>
          <span role="status">{at + 1} of {slides.length}</span>
          <button type="button" aria-label="Next slide" disabled={at === slides.length - 1} onClick={() => move(1)}><Icon d={PATHS.next} size={22} width={2.4} /></button>
        </div>
        <details>
          <summary>Prepare{!price || !hasAfter ? <b> · {[!price && "price", !hasAfter && "after picture"].filter(Boolean).join(" and ")} missing</b> : null}</summary>
          <div className="dk-prep">
            <p>{about}</p>
            <form onSubmit={(e) => { e.preventDefault(); save({ price: new FormData(e.currentTarget).get("price") }); }}>
              <label htmlFor="price">Price to fix this list</label>
              <input id="price" name="price" inputMode="numeric" placeholder="12500" defaultValue={price} maxLength={14} />
              <button className="btn">Save</button>
            </form>
            <label className="dk-file">{hasAfter ? "Change the “after” picture" : "Add the “after” picture"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => addPicture(e.target.files?.[0])} /></label>
            <p role="status">{said}</p>
          </div>
        </details>
        <a href={`/team/lead/${id}`}>Back to the lead</a>
      </div>
    </main>
  );
}
