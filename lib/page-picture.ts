// A real picture of a page, taken by Google's PageSpeed service, so we don't need a browser of our own.
import { createHash } from "node:crypto";
import { read, write } from "./store";

const PICTURE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/;
export function pictureBytes(data: unknown): { type: string; bytes: Buffer } | null {
  const m = typeof data === "string" ? data.match(PICTURE) : null;
  return m ? { type: `image/${m[1]}`, bytes: Buffer.from(m[2], "base64") } : null;
}

/** Null when no picture could be taken. Kept for a week, so the slide opens at once on the call. */
export async function pagePicture(url: string): Promise<string | null> {
  const key = process.env.PAGESPEED_API_KEY;
  if (!key) return null;
  const at = `shot-${createHash("sha256").update(url).digest("hex").slice(0, 32)}`;
  const kept = await read<string>(at);
  if (kept) return kept;
  try {
    const q = new URLSearchParams({ url, key, strategy: "desktop", category: "performance" });
    const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(50_000) });
    const audits = (await res.json())?.lighthouseResult;
    const data = audits?.audits?.["final-screenshot"]?.details?.data ?? audits?.fullPageScreenshot?.screenshot?.data;
    if (!pictureBytes(data) || data.length > 900_000) return null;
    await write(at, data, 7 * 86_400);
    return data;
  } catch {
    return null;
  }
}
