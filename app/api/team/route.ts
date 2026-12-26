import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readLead, setPrice } from "@/lib/lead";
import { pictureBytes } from "@/lib/page-picture";
import { rupees } from "@/lib/report-words";
import { write } from "@/lib/store";
import { sessionOk, TEAM_COOKIE } from "@/lib/team";

export const runtime = "nodejs";
const say = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The team adds the price or the "after" picture before the call. */
export async function POST(req: Request) {
  if (!sessionOk((await cookies()).get(TEAM_COOKIE)?.value)) return say("Please sign in again.", 401);
  const body = Object(await req.json().catch(() => null)) as Record<string, unknown>;
  const record = typeof body.id === "string" ? await readLead(body.id) : null;
  if (!record) return say("We couldn’t find this report.", 404);
  let ok = false;
  if (typeof body.price === "string") {
    const price = body.price.trim() ? rupees(body.price) : "";
    if (price === null) return say("Type the price as a number, such as 12500.");
    ok = await setPrice(record, price);
  } else if (body.after !== undefined) {
    if (typeof body.after !== "string" || body.after.length > 900_000 || !pictureBytes(body.after)) return say("That picture is too large or can’t be read.");
    ok = await write(`after-${record.id}`, body.after, 90 * 86_400);
  }
  return ok ? NextResponse.json({ ok }) : say("That wasn’t saved. Please try again.", 500);
}
