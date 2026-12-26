import { NextResponse } from "next/server";
import { normaliseSite } from "@/lib/audit";
import { readAds, readDetails, text } from "@/lib/details";
import { createLead, setStatus } from "@/lib/lead";
import { ipOf, limiter } from "@/lib/limit";
import { newId } from "@/lib/store";
import { startVisit, visitCookie, visitLead, visitToken } from "@/lib/visit";

export const runtime = "nodejs";
const tooMany = limiter(10, 60);

/** `{ asked: true }` notes that the visitor chose WhatsApp. Anything else is someone who opened the booking page directly. */
export async function POST(req: Request) {
  const body: Record<string, unknown> = Object(await req.json().catch(() => null));
  if (body.asked === true) {
    const record = await visitLead(visitToken(req.headers.get("cookie")));
    if (record) await setStatus(record, "asked_whatsapp");
    return NextResponse.json({ ok: !!record });
  }
  if (text(body.company_fax, 50)) return NextResponse.json({ error: "Please fill in the form again." }, { status: 400 });
  const read = readDetails(body);
  if ("problem" in read) return NextResponse.json({ error: read.problem.text, field: read.problem.field }, { status: 400 });
  if (tooMany(ipOf(req.headers))) return NextResponse.json({ error: "Please message us on WhatsApp instead." }, { status: 429 });
  const { details } = read;
  const { record, saved, kept } = await createLead({ ...details, website: normaliseSite(details.website), ...readAds(body) }, null);
  const visit = newId();
  if (kept) await startVisit(visit, record.id);
  return NextResponse.json({ saved, kept }, { headers: kept ? { "set-cookie": visitCookie(visit, req) } : {} });
}
