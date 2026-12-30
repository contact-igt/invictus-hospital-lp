// Puts calls that aren't in Calendly into the owner's Google Calendar.
// The key Google gives us is kept encrypted, and never reaches the browser or the logs.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { HOW_NAMES, isOver, typeOf, type Call, type Settings } from "./crm";
import { messageLines } from "./email";
import { siteUrl, type LeadRecord } from "./lead";
import { forget, read, write } from "./store";
import { addDays, dayKey, istTime } from "./times";

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const ACCOUNTS = () => process.env.GOOGLE_ACCOUNTS_URL || "https://accounts.google.com";
const OAUTH = () => process.env.GOOGLE_OAUTH_URL || "https://oauth2.googleapis.com";
const API = () => process.env.GOOGLE_API_URL || "https://www.googleapis.com";
const app = () => (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET } : null);
/** The only account that may be connected. */
export const calendarEmail = () => (process.env.GOOGLE_CALENDAR_EMAIL || (process.env.LEAD_EMAIL_TO ?? "").split(",")[0]).trim().toLowerCase();
export const googleReady = () => !!app() && !!calendarEmail();

type Link = { email: string; key: string; since: string; broken?: { at: string; told?: boolean } };
const YEARS = 10 * 365 * 86_400;
export const googleLink = () => read<Link>("google-link");
const lockKey = () => scryptSync(app()?.secret ?? "", "invictus-google-key", 32);
function lock(text: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", lockKey(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
function unlock(text: string): string {
  const [iv, tag, body] = text.split(".").map((s) => Buffer.from(s, "base64url"));
  const d = createDecipheriv("aes-256-gcm", lockKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

/** `gone`: the connection ended and must be made again. `down`: worth trying later. */
export class GoogleError extends Error {
  constructor(public kind: "gone" | "down" | "missing" | "exists", message: string) {
    super(message);
  }
}

// ---- Connecting
const callback = () => `${siteUrl()}/api/google/callback`;
const mark = (t: string) => createHmac("sha256", app()?.secret ?? "").update(`state.${t}`).digest("base64url");
export function connectUrl(now = Date.now()): string {
  const q = new URLSearchParams({
    client_id: app()!.id, redirect_uri: callback(), response_type: "code", scope: `openid email ${SCOPE}`, access_type: "offline", prompt: "consent",
    login_hint: calendarEmail(), state: `${now}.${mark(String(now))}`,
  });
  return `${ACCOUNTS()}/o/oauth2/v2/auth?${q}`;
}
const stateOk = (state: string, now = Date.now()) => {
  const [t, m] = state.split(".");
  const good = Buffer.from(mark(t ?? "")), got = Buffer.from(m ?? "");
  return good.length === got.length && timingSafeEqual(good, got) && now - Number(t) < 15 * 60_000;
};
const token = async (body: Record<string, string>) => {
  let res: Response;
  try {
    res = await fetch(`${OAUTH()}/token`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: app()!.id, client_secret: app()!.secret, ...body }) });
  } catch {
    throw new GoogleError("down", "Google didn’t answer.");
  }
  const said = await res.json().catch(() => null);
  if (!res.ok) throw new GoogleError(said?.error === "invalid_grant" ? "gone" : "down", said?.error === "invalid_grant" ? "The connection to Google ended." : `Google refused the connection (${res.status}).`);
  return said as { access_token: string; expires_in: number; refresh_token?: string; id_token?: string; scope?: string };
};
const revoke = (key: string) => fetch(`${OAUTH()}/revoke`, { method: "POST", signal: AbortSignal.timeout(8_000), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: key }) }).catch(() => null);

export type Connected = "ok" | "wrong" | "permission" | "failed";
/** Finishes the Google sign-in. Saves nothing for any other account. */
export async function connect(code: string, state: string): Promise<Connected> {
  if (!googleReady() || !stateOk(state) || !code) return "failed";
  try {
    const t = await token({ code, grant_type: "authorization_code", redirect_uri: callback() });
    // This came straight from Google over a secure connection, so its contents can be read as they are.
    const who = JSON.parse(Buffer.from(t.id_token?.split(".")[1] ?? "", "base64url").toString("utf8") || "{}");
    if (String(who.email ?? "").toLowerCase() !== calendarEmail() || who.email_verified !== true) {
      await revoke(t.refresh_token ?? t.access_token);
      return "wrong";
    }
    if (!t.scope?.split(" ").includes(SCOPE)) return "permission";
    if (!t.refresh_token) return "failed";
    held = null;
    return (await write("google-link", { email: calendarEmail(), key: lock(t.refresh_token), since: new Date().toISOString() } satisfies Link, YEARS)) ? "ok" : "failed";
  } catch (e) {
    console.error("Google sign-in", e instanceof Error ? e.message : "failed");
    return "failed";
  }
}
export async function disconnect() {
  const link = await googleLink();
  held = null;
  await forget("google-link");
  if (link) try {
    await revoke(unlock(link.key));
  } catch {}
}
/** Remembers that the connection ended. True only the first time, so one email goes out. */
export async function markBroken(): Promise<boolean> {
  const link = await googleLink();
  if (!link || link.broken) return false;
  await write("google-link", { ...link, broken: { at: new Date().toISOString() } }, YEARS);
  return true;
}

// ---- Events
let held: { key: string; token: string; until: number } | null = null;
async function access(): Promise<string> {
  const link = await googleLink();
  if (!link || !app()) throw new GoogleError("gone", "Google Calendar isn’t connected.");
  if (held?.key === link.key && held.until > Date.now()) return held.token;
  let key: string;
  try {
    key = unlock(link.key);
  } catch {
    throw new GoogleError("gone", "The connection to Google ended.");
  }
  const t = await token({ refresh_token: key, grant_type: "refresh_token" });
  held = { key: link.key, token: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 };
  return t.access_token;
}
type GEvent = { id: string; status?: string; hangoutLink?: string };
async function call(method: string, path: string, body?: unknown, again = true): Promise<GEvent | null> {
  const bearer = await access();
  let res: Response;
  try {
    res = await fetch(`${API()}/calendar/v3/calendars/primary/events${path}`, { method, cache: "no-store", signal: AbortSignal.timeout(12_000), headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new GoogleError("down", "Google Calendar didn’t answer.");
  }
  if (res.status === 401 && again) {
    held = null;
    return call(method, path, body, false);
  }
  if (res.status === 404 || res.status === 410) throw new GoogleError("missing", "The event isn’t there.");
  if (res.status === 409) throw new GoogleError("exists", "The event is already there.");
  if (!res.ok) throw new GoogleError(res.status === 401 ? "gone" : "down", `Google Calendar answered ${res.status}.`);
  return res.status === 204 ? null : ((await res.json().catch(() => null)) as GEvent | null);
}
const missing = (kind: GoogleError["kind"]) => (e: unknown) => {
  if (e instanceof GoogleError && e.kind === kind) return null;
  throw e;
};

/** Always the same for the same call, so trying again can never add a second event. Google allows 0-9 and a-v. */
export const eventId = (callId: string) => `c${createHash("sha256").update(callId).digest("hex").slice(0, 40)}`;
export function eventFor(r: LeadRecord, c: Call, s: Settings) {
  const helper = c.who !== s.team[0]?.name ? `, with ${c.who}` : "";
  const event = {
    summary: `${typeOf(r) === "ads" ? "Ads audit call" : "Website call"}: ${r.lead.hospital} (${r.lead.name})${helper}`,
    start: { dateTime: c.start, timeZone: "Asia/Kolkata" }, end: { dateTime: c.end, timeZone: "Asia/Kolkata" },
    description: [`${HOW_NAMES[c.how]}`, ...messageLines(r), c.note && `Notes: ${c.note}`, r.notes && `About them: ${r.notes}`, `Open in the panel: ${siteUrl()}/team/lead/${r.id}`].filter(Boolean).join("\n"),
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 1440 }, { method: "popup", minutes: 15 }] },
  };
  return { event, sum: createHash("sha256").update(JSON.stringify([event, c.how])).digest("hex").slice(0, 16) };
}
/** Calls the panel looks after itself. Calendly adds its own. */
export const wantsEvent = (c: Call, now = Date.now()) => c.state === "up" && !c.calendly && !isOver(c, now);

/** Adds or updates the one event of this call. Gives back the Meet link when there is one. */
export async function putEvent(id: string, event: object, meet: boolean, hasLink: boolean, wait: () => Promise<void>): Promise<string | undefined> {
  const conferenceData = meet ? (hasLink ? undefined : { createRequest: { requestId: `${id}-${Date.now()}`, conferenceSolutionKey: { type: "hangoutsMeet" } } }) : null;
  const body = { ...event, status: "confirmed", ...(conferenceData === undefined ? {} : { conferenceData }) };
  const q = "?conferenceDataVersion=1&sendUpdates=none";
  // Changing comes first: it also brings back an event that was deleted, because the ID stays taken.
  let made = await call("PATCH", `/${id}${q}`, body).catch(missing("missing"));
  if (!made) made = await call("POST", q, { ...body, id, ...(conferenceData ? {} : { conferenceData: undefined }) }).catch(missing("exists"));
  if (!made) made = await call("PATCH", `/${id}${q}`, body);
  if (meet && !made?.hangoutLink) {
    await wait(); // Google makes the link a moment later
    made = await call("GET", `/${id}`).catch(() => made);
  }
  return meet && /^https:\/\/meet\.google\.com\//.test(made?.hangoutLink ?? "") ? made!.hangoutLink : undefined;
}
export const removeEvent = (id: string) => call("DELETE", `/${id}?sendUpdates=none`).catch(missing("missing"));
/** An event for tomorrow, to see that the connection works. */
export async function testEvent(now = Date.now()) {
  const day = addDays(dayKey(new Date(now).toISOString()), 1);
  await call("POST", "?sendUpdates=none", { summary: "Test from the website panel, you can delete this", start: { dateTime: istTime(day, "11:00"), timeZone: "Asia/Kolkata" }, end: { dateTime: istTime(day, "11:15"), timeZone: "Asia/Kolkata" } });
}
