import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuditBooking } from "@/components/ads/AuditBooking";
import { calendlyReady } from "@/lib/calendly";
import { syncLead } from "@/lib/changes";
import { adsLead, callFor } from "@/lib/visit";
import "../../book/book.css";
import "./book-audit.css";

export const metadata: Metadata = { title: "Book your free ads audit | Invictus Global Tech", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const r = await adsLead((await cookies()).toString());
  if (!r) {
    const q = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" && /^(utm_\w+|fbclid|gclid)$/.test(k) ? [[k, v]] : []))).toString();
    redirect(`/hospital-ads${q ? `?${q}` : ""}#audit-form`);
  }
  // The call may have been moved or cancelled in Calendly since we last looked.
  const now = r.booking ? ((await syncLead(r.id).catch(() => null)) ?? r) : r;
  return <AuditBooking booked={callFor(now)} ready={calendlyReady("ads")} />;
}
