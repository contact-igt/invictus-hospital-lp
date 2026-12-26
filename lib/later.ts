import { after } from "next/server";

const running = new Set<Promise<unknown>>();
/** Runs `job` once the answer has gone out. The work it does is also saved with the lead, so a job that is cut short is finished on the next visit. */
export function later(job: () => Promise<unknown>) {
  const safe = async () => {
    const work = job().catch((e) => console.error("Background work", e instanceof Error ? e.message : e));
    running.add(work);
    await work;
    running.delete(work);
  };
  try {
    after(safe);
  } catch {
    void safe(); // not inside a request, such as in tests
  }
}
/** For tests: waits until nothing is running. */
export async function quiet() {
  while (running.size) await Promise.all(running);
}
export const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
/** How long things wait, in milliseconds. "Undo" shows for 6 seconds, and the server waits a little longer. Tests make these shorter. */
export const pace = { undo: 7_000, retry: [1_000, 4_000], link: 3_000 };
