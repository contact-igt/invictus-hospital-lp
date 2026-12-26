// The team's login: one shared password in TEAM_PASSWORD. Nobody can sign in until it is set.
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";

export const TEAM_COOKIE = "invictus_team";
export const ME_COOKIE = "invictus_me";
export const TEAM_HOURS = 12;
export const teamReady = () => (process.env.TEAM_PASSWORD ?? "").length >= 10;

let made: { password: string; key: Buffer } | null = null;
function key(): Buffer {
  const password = process.env.TEAM_PASSWORD ?? "";
  if (made?.password !== password) made = { password, key: scryptSync(password, "invictus-team-session", 32) };
  return made.key;
}
const sign = (until: string) => createHmac("sha256", key()).update(until).digest("base64url");
const same = (a: string, b: string) => {
  const hash = (s: string) => createHmac("sha256", key()).update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
};

export const passwordOk = (typed: string) => teamReady() && same(typed, process.env.TEAM_PASSWORD!);
export function newSession(now = Date.now()): string {
  const until = String(now + TEAM_HOURS * 3_600_000);
  return `${until}.${sign(until)}`;
}
export function sessionOk(cookie: string | undefined, now = Date.now()): boolean {
  if (!teamReady() || !cookie) return false;
  const [until, mark] = cookie.split(".");
  return !!mark && /^\d{13}$/.test(until) && Number(until) > now && same(mark, sign(until));
}
/** Only pages inside /team, so the login can't be used to send someone to another website. */
export const safeNext = (v: unknown) => (typeof v === "string" && /^\/team\/(?:leads|calls|results|settings|(?:report|lead)\/[\w-]{1,80})$/.test(v) ? v : "/team");
/** For routes: is this request signed in? */
export const signedIn = (req: Request) => sessionOk(req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${TEAM_COOKIE}=([^;]+)`))?.[1]);
