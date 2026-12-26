"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { sendTest } from "@/app/team/actions";
import type { EmailResult } from "@/lib/email";

/** Brings in new leads every minute while the page is being looked at. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function TestEmail() {
  const [said, send, busy] = useActionState<EmailResult | null>(sendTest, null);
  return (
    <form action={send} className="ad-test">
      <button className="ad-btn" disabled={busy}>{busy ? "Sending" : "Send a test email"}</button>
      <span role="status">{said ? (said.ok ? "Sent. Check your inbox and spam folder." : said.why) : ""}</span>
    </form>
  );
}
