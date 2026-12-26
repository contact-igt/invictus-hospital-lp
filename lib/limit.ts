// Best effort: each server keeps its own count.
export function limiter(most: number, minutes: number) {
  const seen = new Map<string, number[]>();
  return (who: string): boolean => {
    const now = Date.now();
    const hits = (seen.get(who) ?? []).filter((t) => now - t < minutes * 60_000);
    if (hits.length >= most) return true;
    if (seen.size > 5_000) seen.clear();
    seen.set(who, [...hits, now]);
    return false;
  };
}
export const ipOf = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
