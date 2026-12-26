import { cookies } from "next/headers";
import { readLead } from "@/lib/lead";
import { pagePicture, pictureBytes } from "@/lib/page-picture";
import { read } from "@/lib/store";
import { sessionOk, TEAM_COOKIE } from "@/lib/team";

export const runtime = "nodejs";
export const maxDuration = 60;

/** `n=after` is the team's picture. A number is the page of that "Fix now" finding, and -1 the homepage. */
export async function GET(req: Request) {
  if (!sessionOk((await cookies()).get(TEAM_COOKIE)?.value)) return new Response("Please sign in", { status: 401 });
  const q = new URL(req.url).searchParams;
  const record = await readLead(q.get("id") ?? "");
  if (!record) return new Response("Not found", { status: 404 });
  const site = record.report?.site ?? record.lead.website;
  const page = record.report?.findings.filter((f) => f.level === "fix")[Number(q.get("n"))]?.pages[0] ?? site;
  const picture = pictureBytes(q.get("n") === "after" ? await read(`after-${record.id}`) : await pagePicture(page));
  if (!picture) return new Response("No picture", { status: 404 });
  return new Response(new Uint8Array(picture.bytes), { headers: { "content-type": picture.type, "x-content-type-options": "nosniff", "cache-control": q.get("n") === "after" ? "private, no-store" : "private, max-age=3600" } });
}
