import { createHash, timingSafeEqual } from "node:crypto";
import { housekeeping, shownRows } from "@/lib/changes";
import { allCalls, queue } from "@/lib/crm";
import { emailMorning, emailReady } from "@/lib/email";
import { leadRows } from "@/lib/lead";
import { once, read, write } from "@/lib/store";
import { dayKey } from "@/lib/times";

export const runtime = "nodejs";
export const maxDuration = 120;
const hash = (s: string) => createHash("sha256").update(s).digest();

/** Every morning at 9:30 in India. Vercel may call this twice, so the email goes once a day. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16 || !timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) return new Response("Not allowed", { status: 401 });
  await housekeeping(await leadRows(), true);
  const day = dayKey(new Date().toISOString());
  const said = await once(`lock-morning`, async () => {
    if (!emailReady()) return "off";
    if (await read(`morning-${day}`)) return "already sent";
    const rows = await shownRows();
    const calls = allCalls(rows).filter(({ call }) => call.state === "up" && dayKey(call.start) === day);
    const follow = queue(rows).filter((n) => n.kind === "follow");
    if (!calls.length && !follow.length) return "nothing today";
    const { ok } = await emailMorning(day, calls, follow);
    if (ok) await write(`morning-${day}`, true, 3 * 86_400);
    return ok ? "sent" : "failed";
  });
  return Response.json({ said }, { status: said === "failed" ? 502 : 200 });
}
