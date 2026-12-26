import type { Metadata } from "next";
import Image from "next/image";
import { cookies } from "next/headers";
import { Book } from "@/components/Book";
import { Icon, PATHS } from "@/components/Icons";
import { Sky } from "@/components/Sky";
import { calendlyReady, latest, widgetLink } from "@/lib/calendly";
import { clearBooking, setStatus, type LeadRecord } from "@/lib/lead";
import { visitLead, visitToken } from "@/lib/visit";
import "./book.css";

export const metadata: Metadata = { title: "Book your report call | Invictus Global Tech", robots: { index: false } };

/** The visitor may have moved or cancelled the call in Calendly since we last looked. */
async function upToDate(record: LeadRecord | null): Promise<LeadRecord | null> {
  if (!record?.booking || !calendlyReady()) return record;
  try {
    const booking = await latest(record.booking.invitee);
    return booking ? await setStatus(record, "booked", { booking }) : await clearBooking(record);
  } catch {
    return record;
  }
}

function words(r: LeadRecord | null): { title: React.ReactNode; body: string } {
  if (!r || (!r.report && !r.problem)) return { title: <>Book your <em>free call</em></>, body: "We look at your website together and show you what gets in the way of enquiries." };
  if (!r.report) return { title: <>Let’s look at it <em>together</em></>, body: "Our automatic check couldn’t read your website, so we’ll go through it by hand." };
  const host = new URL(r.report.site).host;
  const fix = r.report.findings.filter((f) => f.level === "fix").length;
  const review = r.report.findings.length - fix;
  const found = [fix ? `${fix} to fix now` : "", review ? `${review} to review` : ""].filter(Boolean).join(" and ");
  return { title: <>Your report is <em>ready</em></>, body: found ? `${found} on ${host}. Let’s go through it together.` : `The automatic check found no problems on ${host}. Let’s look at the parts that need a person.` };
}

export default async function Page() {
  const record = await upToDate(await visitLead(visitToken((await cookies()).toString())));
  const { title, body } = words(record);
  const b = record?.booking;
  return (
    <div className="page">
      <main className="bp">
        <aside className="bs">
          <Sky className="sky-book" preload />
          <a className="bs-logo" href="/"><Image src="/images/logo_dark.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" /></a>
          <div>
            <h1>{title}</h1>
            <p className="bs-body">{body}</p>
            <ul>{["Every problem, page by page", "How the same page can look, fixed", "What it takes, and one clear price"].map((x) => <li key={x}><Icon d={PATHS.tick} stroke="#52E0AC" width={2.8} /><span>{x}</span></li>)}</ul>
          </div>
          <p className="bs-foot">30 minutes, free, on Google Meet</p>
        </aside>
        <section className="bm">
          <Book
            who={record ? { name: record.lead.name, hospital: record.lead.hospital, phone: record.lead.phone, email: record.lead.email } : null}
            checked={!!(record?.report || record?.problem)}
            done={record?.status === "booked" ? { booking: b ? { start: b.start, end: b.end, reschedule: b.reschedule, meet: b.meet } : null } : null}
            ready={calendlyReady()} widget={widgetLink()} onWhatsapp={process.env.WHATSAPP_SENDING === "on"}
          />
        </section>
      </main>
    </div>
  );
}
