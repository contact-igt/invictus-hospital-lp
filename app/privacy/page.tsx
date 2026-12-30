import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Sky } from "@/components/Sky";
import { EMAIL, PHONE } from "@/lib/hospital-ads";
import "./privacy.css";

export const metadata: Metadata = { title: "Privacy | Invictus Global Tech", description: "How we look after your details." };

const PARTS: [string, React.ReactNode][] = [
  ["What we collect", "Your name, phone number, email, hospital name and website. After the call, we also note what you told us about your ads."],
  ["Why we need it", "To prepare your audit, arrange the call and answer you. If you came from an ad, we note which one."],
  ["What we don’t want", "Patient names, patient phone numbers, medical records or passwords. If you send them by mistake, we delete them."],
  ["Who sees it", "Our team, and the services that run our website, calendar and email. We don’t sell your details."],
  ["How long we keep it", "90 days. If we start working together, we keep what the work and the law need."],
  ["Your choice", <>Ask us to show, correct or delete your details, or to stop contacting you. Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a> or call <a href={PHONE.href}>{PHONE.text}</a>.</>],
];

export default function Page() {
  return (
    <div className="page pv">
      <header className="sky">
        <Sky className="sky-pv" preload />
        <Link href="/hospital-ads" aria-label="Back to the audit page"><Image src="/images/logo_dark.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" /></Link>
        <h1>How we look after your details</h1>
      </header>
      <main>
        {PARTS.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
        <Link className="btn" href="/hospital-ads#audit-form">Get my free audit</Link>
      </main>
    </div>
  );
}
