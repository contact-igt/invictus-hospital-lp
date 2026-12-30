import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AuditForm, ToForm } from "@/components/ads/AuditForm";
import { PhoneBar } from "@/components/ads/PhoneBar";
import { Video } from "@/components/ads/Video";
import { WalkedIn } from "@/components/ads/WalkedIn";
import { Clients } from "@/components/Clients";
import { Icon, PATHS } from "@/components/Icons";
import { Reveal } from "@/components/Reveal";
import { Sky } from "@/components/Sky";
import { ADDRESS, ASK_AUDIT, CASES, CASES_NOTE, CHECKLIST, EMAIL, GOOGLE_RATING, LOGOS, MAIN_CASE, PARTNER_BADGE, PHONE, PROMISES, QUESTIONS, QUOTE, STATS } from "@/lib/hospital-ads";
import { siteUrl } from "@/lib/lead";
import { whatsappLink } from "@/lib/whatsapp";
import "./hospital-ads.css";

const title = "Free hospital ads audit | Invictus Global Tech";
const description = "See what one patient really cost you. A free 30-minute audit of your hospital’s Google and Meta ads.";
const site = URL.canParse(siteUrl()) ? new URL(siteUrl()) : undefined;
export const metadata: Metadata = {
  title, description, metadataBase: site, alternates: site ? { canonical: "/hospital-ads" } : undefined,
  openGraph: { title, description, type: "website", siteName: "Invictus Global Tech", locale: "en_IN", ...(site ? { url: "/hospital-ads" } : {}) },
  twitter: { card: "summary_large_image", title, description },
};

/** For search engines. Only what the page itself says. */
const facts = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Invictus Global Tech Pvt Ltd", telephone: "+91 63697 57054", email: EMAIL, address: { "@type": "PostalAddress", streetAddress: "T. Nagar", addressLocality: "Chennai" }, ...(site ? { logo: new URL("/images/logo_light.png", site).href } : {}) },
    { "@type": "FAQPage", mainEntity: QUESTIONS.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ],
};

const Tick = ({ size = 24 }: { size?: number }) => <Icon d={PATHS.tick} size={size} stroke="#007A58" width={2.8} />;
const Cross = ({ stroke, size = 24 }: { stroke: string; size?: number }) => <Icon d={PATHS.close} size={size} stroke={stroke} width={2.6} />;
/** The object in the corner of a tile. `w` is its width on a computer. */
const Thing = ({ src, w, h, show, style }: { src: string; w: number; h: number; show: number; style: React.CSSProperties }) => <Image className="ha-ob" src={src} alt="" width={w} height={h} sizes={`${show}px`} style={{ width: show, height: "auto", ...style }} />;

const STEPS = [
  ["Before the call", "We do a short audit", "Your live ads, website, Google profile and forms."],
  ["First 10 minutes", "We have a discovery call", "You tell us how patients reach you today, and who handles them."],
  ["Next 15 minutes", "We audit live, from your screen", "You share your ad account. We go through it together."],
  ["Last 5 minutes", "We give you the fix", "What to change, in order. We can help you with the fixing too."],
];
const SAMPLE = [
  { text: "38 enquiries never got a second call", tag: "Front desk", color: "amber" },
  { text: "Job searches are using the budget", tag: "Google Ads", color: "green" },
  { text: "The form hides below the photos on a phone", tag: "Page", color: "grey", wide: true },
  { text: "Nobody replies after 7 pm", tag: "WhatsApp", color: "amber", wide: true },
  { text: "Walk-ins aren’t matched to the ad", tag: "Counting", color: "green" },
];
const READY = [["Last month’s ad spend"], ["How many enquired, booked and walked in. A guess is fine."], ["Your ad account, open on a laptop you can share"], ["The person who answers the calls, if they’re free", "wide"]];
const WAY = [
  ["First", "Count", "Set up one place that shows who enquired, booked and walked in."],
  ["Next", "Fix", "Repair the page, the follow-up calls and the searches wasting money."],
  ["Then", "Shift", "Move the budget to the ads that bring patients in."],
  ["Every month", "Show", "Go through the same three numbers with you."],
];
const NOT = ["First place on Google. Nobody outside Google controls that.", "A fixed number of patients.", "Results without your team answering the phone."];

export default function Page() {
  return (
    <>
      <div className="page ha">
        <section className="frame">
          <div className="sky ha-sky">
            <Sky className="sky-ads" preload />
            <header className="top">
              <Image src="/images/logo_light.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" />
              <nav aria-label="Page sections" className="nav">
                <a href="#checks">What we audit</a>
                <a href="#proof">Case studies</a>
                <a href="#how">The call</a>
                <a href="#way">How we work</a>
                <a href="#questions">Questions</a>
              </nav>
              <span className="ha-top">
                <a className="ha-tel" href={PHONE.href}>{PHONE.text}</a>
                <ToForm className="btn top-btn">Free audit</ToForm>
              </span>
            </header>
            <div className="ha-w ha-hero">
              <div>
                <h1>Your ads are running. Who <em>walked in?</em></h1>
                <p className="ha-lead">We audit your hospital’s Google and Meta ads, live with you, and give you the fix.</p>
                <a className="btn ha-white ha-desk" href={whatsappLink(ASK_AUDIT)} target="_blank" rel="noopener"><Icon d={PATHS.chat} size={21} stroke="#007A58" width={2.2} />WhatsApp us</a>
                <p className="ha-under ha-desk">30 minutes, no fee. <a href="#proof">See what we’ve done for other hospitals</a></p>
              </div>
              <AuditForm />
            </div>
          </div>
        </section>

        <main>
          <section className="ha-trust">
            <Clients title={<>Hospitals already <em>trust us with this</em></>} numbers={STATS} logos={LOGOS} times={2}>
              <ul className="ha-safe">{PROMISES.map((p) => <li key={p}><Tick size={22} /><span>{p}</span></li>)}</ul>
              {PARTNER_BADGE || GOOGLE_RATING ? (
                <div className="ha-marks">
                  {PARTNER_BADGE ? <a href={PARTNER_BADGE.link} target="_blank" rel="noopener"><Image src={PARTNER_BADGE.image} alt="Google Partner" width={PARTNER_BADGE.width} height={PARTNER_BADGE.height} /></a> : null}
                  {GOOGLE_RATING ? <a href={GOOGLE_RATING.link} target="_blank" rel="noopener">{GOOGLE_RATING.score} on Google, {GOOGLE_RATING.reviews} reviews</a> : null}
                </div>
              ) : null}
            </Clients>
          </section>

          <section className="ha-w">
            <div className="ha-half ha-hundred">
              <div>
                <h2>100 people enquired. <em>How many walked in?</em></h2>
                <p>You paid for all 100. We find out where the rest went.</p>
              </div>
              <WalkedIn />
            </div>
          </section>

          <section id="checks" className="ha-checks">
            <Reveal className="ha-w">
              <h2>What we audit: seven places <em>patients get lost</em></h2>
              <p className="ha-swipe">Swipe to see all seven</p>
              <div className="ha-tiles">
                <article className="ha-t ha-c7 ha-t1">
                  <h3>Which searches<br /><span>did you pay for?</span></h3>
                  <div className="ha-mock">
                    <div className="ha-row"><span>cataract surgery cost</span><span className="ha-tag green">A patient</span></div>
                    <div className="ha-row"><span>eye hospital jobs near me</span><span className="ha-tag amber">Not a patient</span></div>
                    <div className="ha-row"><span>free eye camp today</span><span className="ha-tag amber">Check it</span></div>
                  </div>
                  <p className="ha-s">An example. Yours come from your own account.</p>
                  <Thing src="/images/i_lens.webp" w={868} h={850} show={300} style={{ right: -64, bottom: -60 }} />
                </article>
                <article className="ha-t ha-c5"><h3>Who calls back,<br /><span>and how soon?</span></h3><p>With your permission, we send one test enquiry and time the first call.</p><Thing src="/images/i_phone.webp" w={574} h={788} show={218} style={{ right: 6, bottom: -92 }} /></article>
                <article className="ha-t ha-c5 ha-t3"><h3>It’s 9 pm.<br />Who replies?</h3><p>We check what happens to an enquiry after the front desk goes home.</p><Thing src="/images/i_watch.webp" w={665} h={816} show={206} style={{ right: -26, bottom: -34 }} /></article>
                <article className="ha-t ha-c7 ha-t4">
                  <h3>Which ad brought<br /><span>the patient who came?</span></h3>
                  <div className="ha-mock">
                    {[["Google", 40, 14], ["Meta", 45, 4], ["YouTube", 15, 2]].map(([k, asked, came]) => <div className="ha-row" key={k}><span>{k}</span><span>{asked} enquired</span><b>{came} came</b></div>)}
                  </div>
                  <p className="ha-s">An example. More enquiries doesn’t always mean more patients.</p>
                </article>
                <article className="ha-t ha-c4"><h3>Where does<br />the ad land?</h3><p>The page, the form and the call button, on a phone.</p><Thing src="/images/o_laptop.webp" w={919} h={800} show={268} style={{ right: -60, bottom: -30 }} /></article>
                <article className="ha-t ha-c4 ha-t6"><h3>How much<br /><span>reaches the ads?</span></h3><p>Your team’s fee and your ad budget, split in two.</p><Thing src="/images/o_steps.webp" w={855} h={784} show={250} style={{ right: -34, bottom: -40 }} /></article>
                <article className="ha-t ha-c4 ha-t7"><h3>Is the wording<br />NMC-safe?</h3><p>We flag words to review under the October 2026 guidelines. It isn’t an official NMC audit.</p><Thing src="/images/i_marker.webp" w={755} h={832} show={228} style={{ right: -22, bottom: -54 }} /></article>
              </div>
              <details className="ha-list">
                <summary>See the full checklist</summary>
                <div>{CHECKLIST.map((g) => <div key={g.key}><h3>{g.title}</h3><ul>{g.items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div>
              </details>
            </Reveal>
          </section>

          <section id="proof" className="ha-w ha-sec">
            <Reveal>
              <h2>Case studies,<br /><em>counted in patients</em></h2>
              <div className="sky ha-sky ha-main-case">
                <Sky className="sky-ads" />
                <div className="ha-half">
                  <div>
                    <p className="ha-who">{MAIN_CASE.who}</p>
                    <p className="ha-huge">{MAIN_CASE.value}</p>
                    <p className="ha-what">{MAIN_CASE.what}</p>
                  </div>
                  <div className="ha-bars ha-desk">
                    {MAIN_CASE.bars.map((b, i) => <div key={b.label}><div><span>{b.label}</span><span>{b.value}</span></div><div className="ha-line"><div style={{ width: `${b.share}%`, background: i ? "#52E0AC" : "#FFD98A" }} /></div></div>)}
                    <p>{MAIN_CASE.sum}</p>
                  </div>
                </div>
              </div>
              <p className="ha-swipe">Swipe for three more</p>
              <div className="ha-cases">
                {CASES.map((c, i) => (
                  <article key={c.who} className={`ha-t ha-case${i + 1}`}>
                    <div>
                      <p className="ha-who">{c.who}<br />{c.time}</p>
                      <p className="ha-num">{c.value}</p>
                      <p className="ha-what">{c.what}</p>
                    </div>
                    {c.bars ? <div className="ha-cols" aria-hidden="true">{c.bars.map((b) => <div key={b.label} style={{ height: `${b.height}%` }}>{b.label}</div>)}</div> : null}
                    {c.note ? <p className="ha-g ha-s">{c.note}</p> : null}
                  </article>
                ))}
              </div>
              <p className="ha-g ha-s ha-past">{CASES_NOTE}</p>
              {QUOTE ? <figure className="ha-quote"><blockquote>{QUOTE.text}</blockquote><figcaption>{QUOTE.name}, {QUOTE.role}</figcaption></figure> : null}
            </Reveal>
          </section>

          <section id="how" className="ha-how">
            <Reveal className="ha-w">
              <div className="ha-half ha-start">
                <div>
                  <h2>A 30-minute call, <em>then the fix</em></h2>
                  <ol className="ha-steps">{STEPS.map(([when, what, more], i) => <li key={when}><span aria-hidden="true">{i + 1}</span><div><p>{when}</p><h3>{what}</h3><p>{more}</p></div></li>)}</ol>
                </div>
                <div className="ha-side">
                  <Video />
                  <figure className="ha-fixes">
                    <figcaption><b>Your fix list</b><span className="ha-tag amber">Sample</span></figcaption>
                    <ol>{SAMPLE.map((f) => <li key={f.text} className={`ha-row ${f.wide ? "ha-desk" : ""}`}><span>{f.text}</span><span className={`ha-tag ${f.color}`}>{f.tag}</span></li>)}</ol>
                  </figure>
                </div>
              </div>
              <div className="ha-half ha-start ha-ready">
                <div><h3>Keep these ready</h3><ul>{READY.map(([x, wide]) => <li key={x} className={wide ? "ha-desk" : undefined}><Tick /><span>{x}</span></li>)}</ul></div>
                <div><h3>Please don’t send</h3><ul>{["Passwords", "Patient names or numbers"].map((x) => <li key={x}><Cross stroke="#A33A2A" /><span>{x}</span></li>)}</ul></div>
              </div>
            </Reveal>
          </section>

          <section id="way" className="ha-w ha-sec">
            <Reveal>
              <h2>If we work together, <em>this is our way</em></h2>
              <ol className="ha-way">{WAY.map(([when, what, more]) => <li key={what}><span>{when}</span><div><h3>{what}</h3><p>{more}</p></div></li>)}</ol>
            </Reveal>
          </section>

          <section id="questions" className="ha-w ha-sec ha-last">
            <Reveal className="ha-ask">
              <div className="ha-not">
                <h2>Three things we <em>won’t promise</em></h2>
                <ul>{NOT.map((x) => <li key={x}><Cross stroke="#FFD98A" size={26} /><span>{x}</span></li>)}</ul>
              </div>
              <div>
                <h2><em>Questions</em></h2>
                <div className="ha-faq">{QUESTIONS.map(({ q, a }) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
              </div>
            </Reveal>
          </section>
        </main>

        <footer className="frame ha-foot">
          <div className="sky ha-sky">
            <Sky className="sky-ads" />
            <div className="ha-close">
              <h2>Find out <em>who walked in</em></h2>
              <p>We find the leak, and give you the fix.</p>
              <ToForm className="btn ha-mint">Get my free audit</ToForm>
              <div className="ha-links">
                <span>{ADDRESS}</span>
                <span><a href={PHONE.href}>{PHONE.text}</a><a href={`mailto:${EMAIL}`}>{EMAIL}</a><Link href="/privacy" prefetch={false}>Privacy</Link><Link href="/terms" prefetch={false}>Terms</Link></span>
              </div>
            </div>
          </div>
        </footer>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(facts).replace(/</g, "\\u003c") }} />
      </div>
      <PhoneBar />
    </>
  );
}
