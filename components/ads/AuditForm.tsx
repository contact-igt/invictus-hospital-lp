"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { adQuery, firstAd, rememberAd, tellMeta } from "@/lib/ads-track";
import { readAuditForm, type AuditField, type AuditProblems } from "@/lib/details";
import { Icon, PATHS } from "../Icons";

const KEPT = "invictus-audit-form";
const FIELDS: { name: AuditField; label: string; type?: string; mode?: "tel" | "url"; fill: string; most: number }[] = [
  { name: "name", label: "Your name", fill: "name", most: 80 },
  { name: "phone", label: "Phone number", type: "tel", mode: "tel", fill: "tel", most: 20 },
  { name: "email", label: "Email", type: "email", fill: "email", most: 200 },
  { name: "hospital", label: "Hospital name", fill: "organization", most: 120 },
  { name: "website", label: "Hospital website (if you have one)", mode: "url", fill: "url", most: 300 },
];
const ORDER: AuditField[] = [...FIELDS.map((f) => f.name), "consent"];

/** Takes the visitor to the form, with the cursor in "Your name". */
export function toForm() {
  const form = document.getElementById("audit-form");
  form?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  form?.querySelector<HTMLInputElement>("[name=name]")?.focus({ preventScroll: true });
}

export function AuditForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<AuditProblems>({});
  const [failed, setFailed] = useState("");

  useEffect(() => {
    rememberAd();
    // Answers stay in this tab only, so "Go back" and the privacy page don't empty the form.
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "{}");
      for (const f of ORDER) {
        const el = form.current?.elements.namedItem(f) as HTMLInputElement | null;
        if (!el || !kept[f]) continue;
        if (f === "consent") el.checked = true;
        else if (!el.value) el.value = kept[f];
      }
    } catch {}
    if (location.hash === "#audit-form") toForm();
  }, []);

  const answers = () => {
    const d = new FormData(form.current!);
    return { ...Object.fromEntries(d), consent: d.has("consent") } as Record<string, unknown>;
  };
  function show(found: AuditProblems) {
    setProblems(found);
    const first = ORDER.find((k) => found[k]);
    if (first) (form.current?.elements.namedItem(first) as HTMLElement | null)?.focus();
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    setFailed("");
    const body = answers(), read = readAuditForm(body);
    if ("problems" in read) return show(read.problems);
    setProblems({});
    sending.current = true;
    setBusy(true);
    let done = false;
    try {
      const res = await fetch("/api/hospital-ads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...firstAd(), ...body }) });
      const said = await res.json();
      if (said.problems) show(said.problems);
      else if (!res.ok) setFailed(said.error);
      else {
        if (said.created) tellMeta("Lead");
        done = true;
        router.push(`/hospital-ads/book${adQuery()}`);
      }
    } catch {
      setFailed("That didn’t go through. Please try again, or message us on WhatsApp.");
    } finally {
      if (!done) {
        sending.current = false;
        setBusy(false);
      }
    }
  }
  function changed(e: React.FormEvent) {
    try {
      sessionStorage.setItem(KEPT, JSON.stringify({ ...answers(), company_fax: undefined }));
    } catch {}
    const name = (e.target as HTMLInputElement).name as AuditField;
    if (problems[name]) setProblems({ ...problems, [name]: undefined });
  }
  const wrong = (k: AuditField) => (problems[k] ? <span className="ha-err" id={`audit-${k}-problem`}><Icon d={PATHS.warn} size={18} />{problems[k]}</span> : null);
  const say = (k: AuditField) => ({ name: k, id: `audit-${k}`, "aria-invalid": problems[k] ? true : undefined, "aria-describedby": problems[k] ? `audit-${k}-problem` : undefined });

  return (
    <form ref={form} id="audit-form" className="ha-form" aria-label="Get a free ads audit" noValidate onSubmit={submit} onChange={changed} data-clarity-mask="true">
      <h2>Don’t know? We’ll find out, free.</h2>
      <p className="ha-g">Tell us where to look. Then pick a time for the call.</p>
      <div className="ha-fields">
        {FIELDS.map((f) => (
          <div key={f.name} className={f.name === "website" ? "ha-wide" : undefined}>
            <label htmlFor={`audit-${f.name}`}>{f.label}</label>
            <input {...say(f.name)} type={f.type ?? "text"} inputMode={f.mode} autoComplete={f.fill} maxLength={f.most} aria-required={f.name !== "website"} {...(f.name === "website" ? { autoCapitalize: "none", spellCheck: false } : {})} />
            {wrong(f.name)}
          </div>
        ))}
      </div>
      <input className="trap" name="company_fax" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <div className="ha-tick">
        <input {...say("consent")} type="checkbox" aria-required />
        <span><label htmlFor="audit-consent">Invictus may contact me by WhatsApp, email or phone.</label> <Link href="/privacy" prefetch={false}>Privacy</Link></span>
      </div>
      {wrong("consent")}
      {failed ? <p className="notice" role="alert"><Icon d={PATHS.warn} />{failed}</p> : null}
      <button type="submit" className="btn" aria-disabled={busy || undefined}>{busy ? "One moment" : "Get my free audit"}</button>
    </form>
  );
}

/** Any other button that leads to the form. */
export function ToForm({ className, children }: { className: string; children: React.ReactNode }) {
  return <a href="#audit-form" className={className} onClick={(e) => { e.preventDefault(); toForm(); }}>{children}</a>;
}
