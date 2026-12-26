"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/team/actions";
import { queue } from "@/lib/crm";
import { Btn, Ic, type IconName } from "./bits";
import { Drawers } from "./Drawers";
import { usePanel } from "./state";

const NAV: [string, IconName, string][] = [["/team", "home", "Today"], ["/team/leads", "ppl", "Leads"], ["/team/calls", "cal", "Calls"], ["/team/results", "bar", "Results"], ["/team/settings", "set", "Settings"]];
export function Shell({ children }: { children: React.ReactNode }) {
  const { rows, now, me, conn, open } = usePanel();
  const path = usePathname();
  const at = path.startsWith("/team/lead") ? "/team/leads" : path;
  const n = queue(rows, now).length;
  const out = <form action={signOut}><button>Sign out</button></form>;
  return (
    <div className="ap">
      <div className="p-top"><Image src="/images/logo_dark.png" alt="Invictus Global Tech" width={122} height={41} loading="eager" />{out}</div>
      <nav className="p-side" aria-label="Main">
        <Image src="/images/logo_dark.png" alt="Invictus Global Tech" width={152} height={51} loading="eager" />
        {NAV.map(([href, icon, name]) => (
          <Link key={href} href={href} className={`p-nv ${at === href ? "p-on" : ""}`} aria-current={at === href ? "page" : undefined}><Ic i={icon} s={22} />{name}{href === "/team" && n ? <i aria-label={`${n} to call back`}>{n}</i> : null}</Link>
        ))}
        <div className="p-ft">{me ? <>You are <b>{me}</b><br /></> : null}<button type="button" onClick={() => open({ k: "me" })} style={{ marginRight: 16 }}>Change</button>{out}</div>
      </nav>
      <main className="p-mn">
        {conn.store === "none" ? <div className="p-note"><span>Leads can’t be kept here yet.</span><Btn onClick={() => open({ k: "connect", what: "store" })}>Show me how</Btn></div> : null}
        {conn.google.state === "broken" && (path === "/team" || path === "/team/settings") ? <div className="p-note" role="alert"><span>Google Calendar is disconnected.</span><a className="p-b p-k" href="/api/google/start">Connect again</a></div> : null}
        {conn.calendly.stale && path !== "/team/results" ? <div className="p-note"><span>Calendly didn’t answer. A call that was just moved or cancelled may still show its old time.</span></div> : null}
        {children}
      </main>
      <Drawers />
    </div>
  );
}
