import { createHash } from "node:crypto";
import { signedByCalendly, type NewsItem } from "@/lib/calendly";
import { onNews } from "@/lib/changes";
import { inTurn } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;
/** Calendly tells us about a booking, a move or a cancellation. It tries again when we answer with an error. */
export async function POST(req: Request) {
  const body = await req.text();
  if (body.length > 100_000 || !signedByCalendly(req.headers.get("calendly-webhook-signature"), body)) return new Response("Not signed", { status: 401 });
  const news = JSON.parse(body) as NewsItem;
  if ((news.event !== "invitee.created" && news.event !== "invitee.canceled") || typeof news.payload?.uri !== "string") return new Response("Not needed");
  try {
    // The same person's news is handled one at a time, so the same update arriving twice can't be handled twice at once.
    const who = createHash("sha256").update(String(news.payload.email ?? news.payload.uri).toLowerCase()).digest("hex").slice(0, 32);
    const done = await inTurn(`news-${who}`, () => onNews(news), 12_000);
    return done === "busy" ? new Response("Busy", { status: 503 }) : new Response("Thanks");
  } catch (e) {
    console.error("News from Calendly", e instanceof Error ? e.message : e);
    return new Response("Try again", { status: 503 });
  }
}
