import Image from "next/image";
import { DOCTOR_PAGE } from "@/lib/packages";
import { whatsappLink } from "@/lib/whatsapp";
import { Icon, PATHS } from "./Icons";

/** For hospitals only. The price shows on /packages, never on the main page. */
export function DoctorCard({ price = false, className = "" }: { price?: boolean; className?: string }) {
  return (
    <article className={`dr ${className}`}>
      <div>
        <h3>Doctor page</h3>
        <p className="dr-body">{DOCTOR_PAGE.body}</p>
        {price ? <div className="amt dr-amt">{DOCTOR_PAGE.price}</div> : <div className="dr-gap" />}
        <ul className="dr-list">{DOCTOR_PAGE.items.map((x) => <li key={x}><Icon d={PATHS.tick} size={21} stroke="#007A58" width={2.8} /><span>{x}</span></li>)}</ul>
        <div className="dr-go">
          <a className="btn" href={whatsappLink("Hello Invictus, I’d like to ask about a doctor page.")}>Ask for a doctor page</a>
          <a className="dr-see" href={DOCTOR_PAGE.example} target="_blank" rel="noopener">See Dr. Senthil’s page</a>
        </div>
      </div>
      <div className="dp">
        <Image className="dd" src="/images/s_senthil.webp" alt="Dr. Senthil Tamilarasan’s personal page on a computer" width={1375} height={861} sizes="(max-width: 1000px) 70vw, 420px" />
        <div className="dm"><Image src="/images/m_senthil.webp" alt="The same page on a phone" width={485} height={2728} sizes="140px" /></div>
      </div>
    </article>
  );
}
