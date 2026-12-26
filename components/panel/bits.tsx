"use client";
import Link from "next/link";
import type { ButtonHTMLAttributes } from "react";
import type { Look } from "@/lib/crm";

const ICONS = {
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  ppl: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.500 2.500-6 6-6s6 2.500 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.800 3 5.500" /></>,
  cal: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  bar: <path d="M5 20V11M12 20V4M19 20v-6" />,
  set: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  chat: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
  call: <path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z" />,
  ok: <path d="M5 12.500l4.500 4.500L19 7.500" />, plus: <path d="M12 5v14M5 12h14" />, warn: <path d="M12 4 2.500 20h19zM12 10v4M12 17v.1" />, x: <path d="M6 6l12 12M18 6 6 18" />,
  find: <><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4.500 4.500" /></>,
  eye: <><circle cx="12" cy="12" r="3" /><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></>,
  back: <path d="M15 5l-7 7 7 7" />, fwd: <path d="M9 5l7 7-7 7" />, clock: <><circle cx="12" cy="12" r="8.500" /><path d="M12 7v5l3 2" /></>,
};
export type IconName = keyof typeof ICONS;
export const Ic = ({ i, s = 21 }: { i: IconName; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[i]}</svg>
);
export const Tag = ({ look = "", icon, children }: { look?: string; icon: IconName; children: React.ReactNode }) => <span className={`p-tg ${look && `p-${look}`}`}><Ic i={icon} s={16} />{children}</span>;
export const State = ({ s }: { s: Look }) => <Tag look={s.look} icon={s.icon}>{s.text}</Tag>;

type B = ButtonHTMLAttributes<HTMLButtonElement> & { look?: "k" | "g" | "w" | "m" | "r" };
export const Btn = ({ look, className = "", ...rest }: B) => <button type="button" className={`p-b ${look ? `p-${look}` : ""} ${className}`} {...rest} />;
/** A round button with only an icon. `label` is read aloud. */
export const Round = ({ icon, label, title, size = 20, ...rest }: Omit<B, "look"> & { icon: IconName; label: string; size?: number }) => <button type="button" className="p-ib" aria-label={label} title={title} {...rest}><Ic i={icon} s={size} /></button>;
export const LeadLink = ({ id, name }: { id: string; name: string }) => <Link className="p-nm" href={`/team/lead/${id}`} prefetch={false}>{name}</Link>;
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="p-mu" style={{ padding: "20px 0 28px" }}>{children}</p>;
