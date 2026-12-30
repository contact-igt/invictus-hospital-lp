import { CALENDAR_WORDS } from "@/lib/hospital-ads";
import { calendarFile } from "@/lib/times";
import { adsLead, callFor, visitLead, visitToken } from "@/lib/visit";

export const runtime = "nodejs";

const file = (text: string, name: string) => new Response(text, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
/** "Add to calendar" for the visitor's own booking. With `type=ads` it is their ads audit. */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("type") === "ads") {
    const r = await adsLead(req.headers.get("cookie")), c = r && callFor(r);
    if (!r || !c) return new Response("We couldn’t find your booking. Message us on WhatsApp and we’ll help.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    return file(calendarFile({ id: r.id, start: c.start, end: c.end, meet: c.meet, words: CALENDAR_WORDS(c.join) }), "invictus-ads-audit.ics");
  }
  const record = await visitLead(visitToken(req.headers.get("cookie")));
  if (!record?.booking) return new Response("We couldn’t find your booking. The details are in your email.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const { start, end, meet, invitee, join } = record.booking;
  const words = invitee ? undefined : { title: "Website report call with Invictus", details: join ? `Meeting link: ${join}` : "The joining details are in your calendar invitation.", place: join };
  return file(calendarFile({ id: record.id, start, end, meet, words }), "invictus-report-call.ics");
}
