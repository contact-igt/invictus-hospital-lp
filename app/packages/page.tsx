import type { Metadata } from "next";
import Image from "next/image";
import { DoctorCard } from "@/components/DoctorCard";
import { Icon, PATHS } from "@/components/Icons";
import { Sky } from "@/components/Sky";
import { INDUSTRIES, toIndustry } from "@/lib/industries";
import { PACKAGES, priceFor, priceNote, ROWS, showsPrices } from "@/lib/packages";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Website packages | Invictus Global Tech", description: "Compare our website packages side by side." };

// Ads that mention a price link here. The main page doesn't.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const industry = toIndustry((await searchParams).industry);
  const { business } = INDUSTRIES[industry];
  return (
    <div className="page">
      <main className="packs">
        <header className="packs-top">
          <Image src="/images/logo_light.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" />
          <a className="btn top-btn" href={whatsappLink()} aria-label="WhatsApp us"><Icon d={PATHS.chat} size={20} stroke="#52E0AC" width={2.2} /><span className="wl">WhatsApp us</span></a>
        </header>
        <section className="packs-in">
          <h1 className="packs-h">Website packages, <em>side by side</em></h1>
          <div className="pks">
            {PACKAGES.map((p, i) => {
              const price = priceFor(p, industry);
              return (
                <article className={`pk ${i === 0 ? "pk-first" : ""}`} key={p.name}>
                  {i === 0 ? <Sky className="sky-pack" preload /> : null}
                  <h2>{p.name}</h2>
                  <div className="pk-price"><p>{price.label}</p><div className="amt">{price.amount}</div></div>
                  <dl>{ROWS.map((r, k) => <div key={r}><dt>{r}</dt><dd className={p.items[k] === "No" ? "no" : ""}>{p.items[k]}</dd></div>)}</dl>
                  <a className="btn pk-btn" href={whatsappLink(`Hello Invictus, I’d like to ask about the ${p.name} website package for ${business}.`)}>{p.button}</a>
                </article>
              );
            })}
          </div>
          <p className="packs-all">Every website has a phone-first design, call and WhatsApp buttons, an enquiry form and a privacy policy page.</p>
          <p className="small packs-note">Backlinks are listings on real business directories. The PR article is a paid placement and is marked as sponsored.</p>
          <p className="small packs-note">{priceNote(industry)}</p>
          {showsPrices(industry) ? <DoctorCard price className="dr-packs" /> : null}
        </section>
      </main>
    </div>
  );
}
