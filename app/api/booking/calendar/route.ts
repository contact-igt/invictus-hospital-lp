import { calendarFile } from "@/lib/times";
import { visitLead, visitToken } from "@/lib/visit";

export const runtime = "nodejs";

/** "Add to calendar" for the visitor's own booking. */
export async function GET(req: Request) {
  const record = await visitLead(visitToken(req.headers.get("cookie")));
  if (!record?.booking) return new Response("We couldn’t find your booking. The details are in your email from Calendly.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const { start, end, meet } = record.booking;
  return new Response(calendarFile({ id: record.id, start, end, meet }), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="invictus-report-call.ics"', "cache-control": "no-store" },
  });
}
