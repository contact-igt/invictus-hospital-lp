import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Sky } from "@/components/Sky";
import { ADDRESS, EMAIL, PHONE } from "@/lib/hospital-ads";
import "../privacy/privacy.css";

export const metadata: Metadata = { title: "Terms | Invictus Global Tech", description: "The terms for our free audit and call." };

// Says only what the site already promises. Check it against /hospital-ads when an offer there changes.
const PARTS: [string, React.ReactNode][] = [
  ["Who we are", <>This website is run by {ADDRESS}. By using it or booking a call, you agree to these terms.</>],
  ["What is free", "The audit and the call cost nothing, with no obligation. You pay only if you ask us to do more work, and we agree the price with you first."],
  ["Your call", "Calls are on Google Meet. You can change the time from your booking page. If we need to move or cancel a call, we’ll tell you."],
  ["Your accounts", "Your ad account stays yours. We never ask for passwords. On the call, you open the account and share your screen."],
  ["What not to send", "Please don’t send patient names, patient phone numbers, medical records or passwords. Send only details you are allowed to share."],
  ["What the audit is", "It is our opinion, based on what is public and what you show us. It is not legal or medical advice, or an official review by any council or regulator."],
  ["Results", "Every hospital is different. The results we show are past results, not a promise."],
  ["Your details", <>Our <Link href="/privacy">privacy page</Link> says how we look after them.</>],
  ["Questions", <>Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a> or call <a href={PHONE.href}>{PHONE.text}</a>.</>],
];

export default function Page() {
  return (
    <div className="page pv">
      <header className="sky">
        <Sky className="sky-pv" preload />
        <Link href="/hospital-ads" aria-label="Back to the audit page"><Image src="/images/logo_dark.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" /></Link>
        <h1>Terms for our free audit</h1>
      </header>
      <main>
        {PARTS.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
        <Link className="btn" href="/hospital-ads#audit-form">Get my free audit</Link>
      </main>
    </div>
  );
}
