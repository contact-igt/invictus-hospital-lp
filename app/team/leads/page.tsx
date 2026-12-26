import type { Metadata } from "next";
import { LeadTable, Panel } from "@/components/Panel";
import { INDUSTRIES, INDUSTRY_KEYS } from "@/lib/industries";
import { leadRows } from "@/lib/lead";
import { search } from "@/lib/panel";
import { teamOnly } from "@/lib/team-session";
import "../admin.css";

export const metadata: Metadata = { title: "Leads", robots: { index: false } };
const MOST = 200;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await teamOnly("/team/leads");
  const q = await searchParams;
  const one = (v: unknown) => (typeof v === "string" ? v.slice(0, 100) : "");
  const want = { text: one(q.q), status: one(q.status), industry: one(q.industry) };
  const all = await leadRows();
  const rows = search(all, want);
  return (
    <Panel at="/team/leads" title="Leads">
      <form className="ad-find">
        <label><span className="sr">Search</span><input name="q" type="search" placeholder="Name, business, email, phone or website" defaultValue={want.text} /></label>
        <label><span className="sr">Status</span><select name="status" defaultValue={want.status}><option value="">Any status</option><option value="booked">Booked</option><option value="asked_whatsapp">Asked on WhatsApp</option><option value="no_booking">Not booked</option><option value="cancelled">Cancelled the call</option></select></label>
        <label><span className="sr">Industry</span><select name="industry" defaultValue={want.industry}><option value="">Any industry</option>{INDUSTRY_KEYS.map((k) => <option key={k} value={k}>{INDUSTRIES[k].tab}</option>)}</select></label>
        <button className="ad-btn">Search</button>
        {want.text || want.status || want.industry ? <a className="ad-more" href="/team/leads">Clear</a> : null}
      </form>
      <section className="ad-card">
        <p className="ad-count">{rows.length > MOST ? `Newest ${MOST} of ${rows.length} leads` : `${rows.length} ${rows.length === 1 ? "lead" : "leads"}`}</p>
        {rows.length ? <LeadTable rows={rows.slice(0, MOST)} /> : <p className="ad-empty">{all.length ? "No lead matches this search." : "No leads yet."}</p>}
      </section>
    </Panel>
  );
}
