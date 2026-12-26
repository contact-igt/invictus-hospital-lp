"use client";
import { useId, useState } from "react";
import { looksLikeWebsite } from "@/lib/details";
import { INDUSTRIES } from "@/lib/industries";
import { Icon, PATHS } from "./Icons";
import { useLanding } from "./Landing";

/** Step 1, used at the top and the bottom of the page. Both share what was typed. */
export function WebsiteForm({ id }: { id?: string }) {
  const { industry, website, setWebsite, openPanel } = useLanding();
  const [error, setError] = useState(false);
  const field = useId();
  const example = INDUSTRIES[industry].exampleSite;

  return (
    <div className="step1" id={id}>
      <form
        className="fb"
        aria-label="Check your website"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!looksLikeWebsite(website)) {
            setError(true);
            document.getElementById(field)?.focus();
            return;
          }
          openPanel();
        }}
      >
        <label htmlFor={field} className="sr">Your website address</label>
        <input
          id={field} name="website" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={300}
          placeholder={example} value={website} aria-invalid={error || undefined} aria-describedby={error ? `${field}-e` : undefined}
          onChange={(e) => {
            setWebsite(e.target.value);
            setError(false);
          }}
        />
        <button type="submit" className="btn">
          <span>Check it free</span>
          <span className="ar"><Icon d={PATHS.arrow} size={22} stroke="#0B1F1A" width={2.6} /></span>
        </button>
      </form>
      {error ? <p className="notice" role="alert" id={`${field}-e`}><Icon d={PATHS.warn} />Enter your website address, such as {example}.</p> : null}
    </div>
  );
}
