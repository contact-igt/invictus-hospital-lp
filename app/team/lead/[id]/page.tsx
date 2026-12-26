import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Panel, wa } from "@/components/Panel";
import { short } from "@/lib/audit";
import { industryName } from "@/lib/industries";
import { messageFor, readLead } from "@/lib/lead";
import { teamOnly } from "@/lib/team-session";
import { fullTime } from "@/lib/times";
import "../../admin.css";

export const metadata: Metadata = { title: "Lead", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await teamOnly(`/team/lead/${id}`);
  const r = await readLead(id);
  if (!r) notFound();
  const { lead, report } = r;
  const ad = (["utm_source", "utm_campaign", "utm_content", "fbclid"] as const).filter((k) => lead[k]);
  const facts: [string, React.ReactNode][] = [
    ["Name", lead.name],
    ["WhatsApp", <a key="w" href={wa(lead.phone)} target="_blank" rel="noopener">{lead.phone}</a>],
    ["Email", <a key="e" href={`mailto:${lead.email}`}>{lead.email}</a>],
    ["Website", <a key="s" href={lead.website} target="_blank" rel="noopener noreferrer">{lead.website}</a>],
    ["Industry", industryName(lead.industry, lead.industry_other)],
    ["Came in", fullTime(r.createdAt)],
    ["Call", r.booking ? fullTime(r.booking.start) : r.status === "booked" ? "See the time in Calendly" : r.cancelled ? `Cancelled (was ${fullTime(r.cancelled)})` : "Not booked"],
    ...(r.note ? [["They asked", r.note] as [string, string]] : []),
    ["Price to fix", r.price ?? "Not added"],
    ...ad.map((k) => [k, lead[k]] as [string, string]),
    ["Email to you", !r.email ? "Not set up when this lead came in" : r.email.ok ? "Sent" : `Not sent. ${r.email.why ?? ""}`],
  ];
  return (
    <Panel at="/team/leads" title={lead.hospital} tools={<Badge r={r} />}>
      <div className="ad-acts">
        <a className="ad-btn" href={`/team/report/${r.id}`}>Slides for the call</a>
        <a className="ad-btn soft" href={`${wa(lead.phone)}?text=${encodeURIComponent(messageFor(r))}`} target="_blank" rel="noopener">Message on WhatsApp</a>
        <a className="ad-btn soft" href={`tel:${lead.phone}`}>Call</a>
      </div>
      <div className="ad-two">
        <section className="ad-card"><h2>Details</h2><dl className="ad-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
        <section className="ad-card">
          <h2>What the check found</h2>
          {report ? (
            <>
              <p className="ad-count">{report.pagesChecked} {report.pagesChecked === 1 ? "page" : "pages"} read</p>
              <ul className="ad-found">
                {report.findings.map((f, i) => (
                  <li key={i}><span className={`tag ${f.level === "fix" ? "fix" : "check"}`}>{f.level === "fix" ? "Fix now" : "Review"}</span><div><b>{f.title}</b><p>{f.detail}</p>{f.pages.length ? <small>{f.pages.slice(0, 5).map(short).join(", ")}{f.pages.length > 5 ? ` and ${f.pages.length - 5} more` : ""}</small> : null}</div></li>
                ))}
              </ul>
              {report.findings.length ? null : <p className="ad-empty">No problems found.</p>}
            </>
          ) : <p className="ad-empty">{r.problem ? "The website couldn’t be read. Review it by hand." : "This person booked without running the check."}</p>}
        </section>
      </div>
    </Panel>
  );
}
