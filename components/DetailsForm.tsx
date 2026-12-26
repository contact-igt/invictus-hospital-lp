"use client";
import { useEffect, useRef, useState } from "react";
import { AD_FIELDS, readDetails, type Field } from "@/lib/details";
import { INDUSTRIES, INDUSTRY_KEYS, type IndustryKey } from "@/lib/industries";
import { Icon, PATHS } from "./Icons";

export type Problem = { field?: string; text: string };
type Props = {
  title: React.ReactNode;
  /** Filled in already, on the landing page. Without it the form asks for the website too. */
  website?: string;
  /** Left out on the booking page, where we don't know it yet. */
  industry?: IndustryKey;
  typed?: string;
  button: string;
  busy?: boolean;
  problem: Problem | null;
  setProblem: (p: Problem | null) => void;
  onSend: (body: Record<string, unknown>) => void;
};

/** Name, business, industry, email, WhatsApp number and consent. */
export function DetailsForm({ title, website, industry, typed = "", button, busy, problem, setProblem, onSend }: Props) {
  const [chosen, setChosen] = useState<IndustryKey | "">(industry ?? "");
  const [other, setOther] = useState(typed);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => setChosen(industry ?? ""), [industry]);
  useEffect(() => setOther(typed), [typed]);
  useEffect(() => {
    if (problem?.field) (form.current?.elements.namedItem(problem.field) as HTMLElement | null)?.focus();
  }, [problem]);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const query = new URLSearchParams(location.search);
    const body = { ...Object.fromEntries(AD_FIELDS.flatMap((k) => (query.get(k) ? [[k, query.get(k)]] : []))), website, ...Object.fromEntries(new FormData(e.currentTarget)) } as Record<string, unknown>;
    const read = readDetails(body);
    if ("problem" in read) return setProblem(read.problem);
    if (!chosen) return setProblem({ field: "industry", text: "Choose your industry." });
    setProblem(null);
    onSend({ ...body, consent: true });
  }

  const field = (name: Field) => ({ id: `lead-${name}`, name, "aria-invalid": problem?.field === name || undefined, "aria-describedby": problem?.field === name ? "lead-problem" : undefined });
  const notice = (...names: (Field | undefined)[]) => (problem && names.some((n) => n === problem.field) ? <p className="notice" role="alert" id="lead-problem"><Icon d={PATHS.warn} />{problem.text}</p> : null);

  return (
    <form ref={form} onSubmit={submit} noValidate className="panel-form" onChange={() => problem && setProblem(null)}>
      {title}
      {website === undefined ? (
        <>
          <div><label htmlFor="lead-website">Website</label><input {...field("website")} type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={300} placeholder="yourbusiness.com" /></div>
          {notice("website")}
        </>
      ) : null}
      <div className="two">
        <div><label htmlFor="lead-name">Your name</label><input {...field("name")} type="text" autoComplete="name" maxLength={80} /></div>
        <div><label htmlFor="lead-hospital">Business name</label><input {...field("hospital")} type="text" autoComplete="organization" maxLength={120} /></div>
      </div>
      {notice("name", "hospital")}
      <div className={chosen === "other" ? "two" : ""}>
        <div>
          <label htmlFor="lead-industry">Industry</label>
          <select {...field("industry")} value={chosen} onChange={(e) => setChosen(e.target.value as IndustryKey)}>
            {chosen ? null : <option value="">Choose one</option>}
            {INDUSTRY_KEYS.map((k) => <option key={k} value={k}>{INDUSTRIES[k].option}</option>)}
          </select>
        </div>
        {chosen === "other" ? <div><label htmlFor="lead-industry_other">Your industry</label><input {...field("industry_other")} type="text" maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} /></div> : null}
      </div>
      {notice("industry")}
      <div><label htmlFor="lead-email">Email</label><input {...field("email")} type="email" autoComplete="email" maxLength={200} /></div>
      {notice("email")}
      <div><label htmlFor="lead-phone">WhatsApp number</label><input {...field("phone")} type="tel" autoComplete="tel" maxLength={20} /></div>
      {notice("phone")}
      <input className="trap" name="company_fax" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <label className="tick"><input {...field("consent")} type="checkbox" /><span>Invictus may contact me about this report by WhatsApp, email or phone.</span></label>
      {notice("consent")}
      {notice(undefined)}
      <button type="submit" className="btn panel-btn" aria-disabled={busy || undefined}>{busy ? "One moment" : button}</button>
    </form>
  );
}

/** Counted by Meta only when a lead was really saved. */
export const trackLead = () => (window as { fbq?: (...a: string[]) => void }).fbq?.("track", "Lead");
/** Marks the same lead as "asked on WhatsApp". Never holds up the link. */
export const askedOnWhatsapp = () => void fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: '{"asked":true}', keepalive: true }).catch(() => {});
