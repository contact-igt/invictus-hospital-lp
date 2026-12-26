"use client";
import { useEffect, useRef } from "react";

/** A short fade as a section appears. Without JavaScript, or with reduced motion, everything is simply visible. */
export function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches || el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add("waiting");
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.classList.remove("waiting");
        seen.disconnect();
      },
      { rootMargin: "0px 0px -60px" },
    );
    seen.observe(el);
    return () => {
      seen.disconnect();
      el.classList.remove("waiting");
    };
  }, []);
  return <div ref={ref} className={`reveal ${className}`}>{children}</div>;
}
