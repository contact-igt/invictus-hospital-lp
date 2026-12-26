// A short-lived ID that carries a visitor from the check to the booking page.
// It lives in a cookie the page's scripts can't read, so no details ever appear in the web address.
import { read, write } from "./store";
import { readLead, type LeadRecord } from "./lead";

const NAME = "invictus_visit";
const HOURS = 24;

export const visitCookie = (token: string, req: Request) => {
  const secure = req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https:");
  return `${NAME}=${token}; Path=/; Max-Age=${HOURS * 3600}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
};
export const startVisit = (token: string, leadId: string) => write(`visit-${token}`, leadId, HOURS * 3600);

export function visitToken(cookies: string | null): string {
  return cookies?.match(new RegExp(`(?:^|;\\s*)${NAME}=([\\w-]{20,40})(?:;|$)`))?.[1] ?? "";
}
export async function visitLead(token: string): Promise<LeadRecord | null> {
  const id = token ? await read<string>(`visit-${token}`) : null;
  return id ? readLead(id) : null;
}
