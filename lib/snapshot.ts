// Everything the panel shows, in one answer. Only for people who are signed in.
import { createHash } from "node:crypto";
import { calendlyReady } from "./calendly";
import { calendlyStale, shownRows } from "./changes";
import type { Row, Settings } from "./crm";
import { emailReady } from "./email";
import { calendarEmail, googleLink, googleReady } from "./google";
import { panelSettings } from "./settings";
import { read, storeKind } from "./store";
import { ME_COOKIE } from "./team";

export type Connections = {
  mail: { on: boolean; to: string };
  calendly: { on: boolean; live: boolean; stale: boolean };
  google: { state: "on" | "broken" | "off" | "setup"; email: string };
  store: "database" | "folder" | "none";
};
export type Snapshot = { tag: string; rows: Row[]; settings: Settings; me: string | null; conn: Connections };

/** Who is using the panel. The password is shared, so each person says who they are once. */
export function whoIs(cookies: string | null, s: Settings): string | null {
  const said = decodeURIComponent(cookies?.match(new RegExp(`(?:^|;\\s*)${ME_COOKIE}=([^;]*)`))?.[1] ?? "");
  return s.team.find((m) => m.name === said)?.name ?? (s.team.length === 1 ? s.team[0].name : null);
}
export async function snapshot(cookies: string | null): Promise<Snapshot> {
  const [rows, settings, link, live] = await Promise.all([shownRows(), panelSettings(), googleLink(), read<string>("panel-news")]);
  const body = {
    rows, settings, me: whoIs(cookies, settings),
    conn: {
      mail: { on: emailReady(), to: process.env.LEAD_EMAIL_TO ?? "" }, calendly: { on: calendlyReady(), live: calendlyReady() && !!live, stale: calendlyStale() },
      google: { state: link?.broken ? "broken" : link ? "on" : googleReady() ? "off" : "setup", email: calendarEmail() }, store: storeKind(),
    } satisfies Connections,
  };
  return { tag: createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 20), ...body };
}
