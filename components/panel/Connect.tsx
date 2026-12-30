"use client";
import { Btn } from "./bits";
import { Head } from "./Drawers";
import { usePanel } from "./state";

const SITE = "the person who looks after this website";
/** Short steps for one connection. Names of settings stay in the README, for whoever adds them. */
export function Connect({ what }: { what: "mail" | "calendly" | "google" | "store" }) {
  const { conn, shut } = usePanel();
  const email = conn.google.email || conn.mail.to || "your own address";
  const canSignIn = what === "google" && conn.google.state !== "setup";
  const [title, why, steps] = {
    mail: ["Connect emails", "You get an email for every new lead, and when a call is booked, moved or cancelled.", [
      <>Open a free account at <a className="p-lnk" href="https://resend.com/signup" target="_blank" rel="noopener">resend.com</a> with {conn.mail.to || "the address that should get the emails"}.</>,
      <>There, open API Keys and create one. Copy it.</>,
      <>Give it to {SITE}. They add it to the website’s private settings. The project’s README says where.</>,
      <>Come back here and press “Send a test email”.</>,
    ]],
    calendly: ["Connect Calendly", "Visitors then book in your real free times, and changes reach Calendly.", [
      <>Sign in to <a className="p-lnk" href="https://calendly.com" target="_blank" rel="noopener">calendly.com</a>. Open your profile menu, then Developer, then Personal access tokens.</>,
      <>Create a token. Calendly shows it only once, so copy it. Allow it to read your user and event types, to read and write scheduled events, and to write webhooks.</>,
      <>Give the token and the name of your event to {SITE}. The project’s README says where they go.</>,
      <>In Calendly, open Availability, then Calendar settings. Connect your Google Calendar and choose it under “Calendar to add events to”.</>,
    ]],
    google: ["Connect Google Calendar", conn.calendly.on ? "Calls that aren’t in Calendly are then added to your calendar, and kept up to date." : "Visitors then pick from your call hours, minus the times you are busy. Each call goes into your calendar with a Google Meet link.", canSignIn ? [
      <>Press the button below. Google’s own sign-in page opens.</>, <>Choose {email}. Any other account is refused.</>, <>Allow it to see and change events. It asks for nothing else.</>,
    ] : [
      <>In Google Cloud, create a project with your {email} account and turn on the Google Calendar API.</>,
      <>Under Google Auth Platform, set the audience to Internal. A personal Gmail address can’t choose that: choose External, then press “Publish app”.</>,
      <>Create a client of the type “Web application”. Google shows two keys.</>,
      <>Give both to {SITE}. The README has the exact web address Google asks for, and says where the keys go.</>,
      <>Come back here and press Connect again.</>,
    ]],
    store: ["Keep leads online", "This website has nowhere to keep leads yet.", [<>In Vercel, open this project, then Storage.</>, <>Add Upstash Redis and connect it to the project.</>, <>Put the website online again.</>]],
  }[what] as [string, string, React.ReactNode[]];
  return (
    <>
      <div className="p-bd"><Head>{title}</Head><p>{why}</p><ol className="p-steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
      <div className="p-fo">{canSignIn ? <a className="p-b p-k" href="/api/google/start">Continue to Google</a> : null}<Btn onClick={shut}>Close</Btn></div>
    </>
  );
}
