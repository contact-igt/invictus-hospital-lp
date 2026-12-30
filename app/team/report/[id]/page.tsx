import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { Deck } from "@/components/Deck";
import { Icon, PATHS } from "@/components/Icons";
import { RealPicture } from "@/components/RealPicture";
import { Sky } from "@/components/Sky";
import { short } from "@/lib/audit";
import { syncLead } from "@/lib/changes";
import { typeOf } from "@/lib/crm";
import { readLead } from "@/lib/lead";
import { PACKAGES, priceFor } from "@/lib/packages";
import { attention, plan, visitorPath, wordsFor } from "@/lib/report-words";
import { read } from "@/lib/store";
import { teamOnly } from "@/lib/team-session";
import { fullTime } from "@/lib/times";
import "../../team.css";

export const metadata: Metadata = { title: "Report slides", robots: { index: false } };
const page = (url: string) => (short(url) === "homepage" ? "Homepage" : short(url));
const places = (urls: string[]) => `${urls.length ? page(urls[0]) : "Homepage"}${urls.length > 1 ? ` and ${urls.length - 1} more ${urls.length === 2 ? "page" : "pages"}` : ""}`;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await teamOnly(`/team/report/${id}`);
  const r = (await syncLead(id).catch(() => null)) ?? (await readLead(id));
  if (!r) notFound();
  if (typeOf(r) === "ads") redirect(`/team/lead/${id}`); // slides are for website checks
  const hasAfter = !!(await read<string>(`after-${id}`));
  const { lead, report } = r;
  const site = report?.site ?? lead.website;
  const host = site ? new URL(site).host : lead.hospital;
  const findings = report?.findings ?? [];
  const fix = findings.filter((f) => f.level === "fix");
  const review = findings.length - fix.length;
  const picture = (n: number, url: string) => <Frame label={new URL(url).host}><RealPicture src={`/api/team/picture?id=${id}&n=${n}`} url={url} alt={`${page(url)} of ${host} today`} /></Frame>;

  const slides = [
    <section key="title" className="sl-sky">
      <Sky className="sky-slide" />
      <Image src="/images/logo_dark.png" alt="Invictus Global Tech" width={190} height={64} loading="eager" />
      <div className="sl-title"><h2>What we found on<br /><em>{host}</em></h2><p>Website report for {lead.hospital}</p></div>
      <Image className="sl-lens" src="/images/i_lens.webp" alt="" width={868} height={850} loading="eager" />
    </section>,
    ...(report ? [
      <section key="count">
        <h2>{attention(findings.length)} <em>your attention</em></h2>
        <p className="sl-lead">We read {report.pagesChecked} public {report.pagesChecked === 1 ? "page" : "pages"}.</p>
        <div className="sl-three sl-count">
          <div className="c-amber"><b>{fix.length}</b><p>to fix now.{fix.length ? " Visitors get stuck here." : ""}</p></div>
          <div className="c-mint"><b>{review}</b><p>to review with you</p></div>
          <div className="c-ink"><b>{report.passed.length}</b><p>checks with no problem found</p></div>
        </div>
      </section>,
      ...fix.map((f, i) => {
        const w = wordsFor(f);
        const url = f.pages[0] ?? report.site;
        return (
          <section key={`fix-${i}`} className="sl-white">
            <div className="sl-find">
              <div>{picture(i, url)}<p className="sl-under">{page(url)}</p></div>
              <div>
                <span className="tag fix">Fix now, {i + 1} of {fix.length}</span>
                <h2>{f.title}</h2>
                <dl><div><dt>Where</dt><dd>{places(f.pages)}</dd></div><div><dt>What the visitor sees</dt><dd>{w.sees}</dd></div><div><dt>The fix</dt><dd>{w.fix}</dd></div></dl>
              </div>
            </div>
          </section>
        );
      }),
      <section key="path" className="sl-sky">
        <Sky className="sky-slide" />
        <h2>Where a visitor <em>gets stuck</em></h2>
        <div className="sl-path">
          {visitorPath(findings).map((s) => (
            <div key={s.name} className={s.stuck ? "stuck" : ""}>
              <span><Icon d={s.stuck ? PATHS.warn : PATHS.tick} size={32} width={2.6} /></span>
              <div><p>{s.name}</p><small>{s.note}</small></div>
            </div>
          ))}
        </div>
        {fix.length ? <p className="sl-foot">One break in the path is enough to lose the enquiry.</p> : null}
      </section>,
    ] : []),
    <section key="after">
      <h2>The same page, <em>fixed</em></h2>
      <div className="sl-two">
        <div>{site ? picture(-1, site) : <Frame label={lead.hospital}><div className="no-pic"><b>No website yet</b></div></Frame>}<p>Today</p></div>
        <div>
          <Frame label="New design">{hasAfter ? <RealPicture src={`/api/team/picture?id=${id}&n=after`} url="" alt="The same page, fixed" /> : <div className="no-pic"><b>Add the “after” picture</b><span>Use the button under the slide</span></div>}</Frame>
          <p>After</p>
        </div>
      </div>
    </section>,
    <section key="plan">
      <h2>How we <em>fix it</em></h2>
      <div className="sl-three sl-plan">
        {plan(findings).map((s, i) => (
          <div key={s.title}>
            <small>Step {i + 1}</small><p>{s.title}</p>
            <ul>{(s.tasks.length ? s.tasks.slice(0, 5) : ["Nothing needed here"]).map((t) => <li key={t}>{t}</li>)}{s.tasks.length > 5 ? <li>and {s.tasks.length - 5} more</li> : null}</ul>
            <Image src={`/images/o_${s.object}.webp`} alt="" width={210} height={210} style={{ height: "auto" }} />
          </div>
        ))}
      </div>
    </section>,
    <section key="cost" className="sl-sky">
      <Sky className="sky-slide" />
      <h2>What it <em>costs</em></h2>
      <div className="sl-three sl-cost">
        <div className="first">
          <p>Fix this list</p>
          {r.price ? <b>{r.price}</b> : <b className="add-price">Add price</b>}
          <small>{r.price ? "One price, plus GST" : "Your team adds this before the call"}</small>
          <Ticks list={[findings.length ? `${findings.length === 1 ? "The one thing" : `All ${findings.length} things`} we found` : "What we agree on the call", "A second check when we finish"]} dark />
        </div>
        <div>
          <p>New website</p>
          <b>{priceFor(PACKAGES[0], lead.industry) === PACKAGES[0].price ? `From ${PACKAGES[0].price.amount}` : "Get a quote"}</b>
          <small>Up to 5 pages, plus GST</small>
          <Ticks list={["Everything on the list", "New design, phones first", "Basic SEO on every page"]} />
        </div>
        <div>
          <p>Enterprise</p><b>Custom</b><small>More than 20 pages</small>
          <Ticks list={["Monthly SEO and articles", "Every branch on Google"]} />
        </div>
      </div>
      <p className="sl-foot small-foot">Nothing starts until you say yes. Terms and conditions apply.</p>
    </section>,
  ];
  const call = r.status === "booked" ? (r.booking ? `Call: ${fullTime(r.booking.start)}` : "Booked in Calendly") : r.status === "asked_whatsapp" ? "Asked on WhatsApp" : "Not booked yet";
  return <Deck id={id} slides={slides} price={r.price ?? ""} hasAfter={hasAfter} about={`${lead.name}, ${lead.hospital}. ${call}.${r.note ? ` They asked: ${r.note}` : ""}`} />;
}

const Frame = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="bw"><div className="bw-bar"><i /><i /><i /><span>{label}</span></div><div className="sl-pic">{children}</div></div>;
const Ticks = ({ list, dark }: { list: string[]; dark?: boolean }) => <ul>{list.map((t) => <li key={t}><Icon d={PATHS.tick} size={24} width={2.8} stroke={dark ? "#007A58" : "#52E0AC"} /><span>{t}</span></li>)}</ul>;
