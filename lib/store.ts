// Keeps checks and leads between pages. Two places are supported:
// - A Redis database with a web address (Upstash, also offered inside Vercel). Needed on Vercel.
// - A private folder on this computer or your own server. Used when no database is set.
import { randomBytes } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const redis = () => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
};
async function command(db: { url: string; token: string }, ...args: (string | number)[]): Promise<unknown> {
  const res = await fetch(db.url, { method: "POST", headers: { authorization: `Bearer ${db.token}` }, body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`The database answered ${res.status}`);
  return (await res.json()).result;
}

const folder = () => process.env.DATA_DIR || path.join(process.cwd(), ".data");
const file = (key: string) => {
  if (!/^[a-z]+-[\w-]{1,80}$/.test(key)) throw new Error("Bad key");
  return path.join(/* turbopackIgnore: true */ folder(), `${key}.json`);
};

/** A long random ID that can't be guessed. */
export const newId = () => randomBytes(18).toString("base64url");
const isKey = (key: string) => /^[a-z]+-[\w-]{1,80}$/.test(key);

/** Null when there is nothing. With `strict`, a database that can't be reached is an error and not "nothing". */
export async function read<T>(key: string, strict = false): Promise<T | null> {
  if (!isKey(key)) return null;
  try {
    const db = redis();
    if (db) {
      const text = await command(db, "GET", key);
      return typeof text === "string" ? (JSON.parse(text) as T) : null;
    }
    const { until, value } = JSON.parse(await readFile(file(key), "utf8"));
    // Leads are never deleted, not even those saved while the rule was 90 days.
    if (until === undefined || /^(lead|after)-/.test(key) || Date.now() < until) return value as T;
    await rm(file(key), { force: true });
    return null;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Reading failed", e instanceof Error ? e.message : e);
      if (strict) throw e;
    }
    return null;
  }
}

/** True once the value is really kept. Without `seconds` it is kept for good. */
export async function write(key: string, value: unknown, seconds?: number): Promise<boolean> {
  try {
    const db = redis();
    if (db) return (await command(db, "SET", key, JSON.stringify(value), ...(seconds ? ["EX", seconds] : []))) === "OK";
    await mkdir(folder(), { recursive: true, mode: 0o700 });
    const temporary = `${file(key)}.${randomBytes(4).toString("hex")}`;
    await writeFile(temporary, JSON.stringify({ until: seconds && Date.now() + seconds * 1000, value }), { mode: 0o600 });
    await rename(temporary, file(key)); // never leaves a half-written file behind
    return true;
  } catch (e) {
    console.error("Saving failed", e instanceof Error ? e.message : e);
    return false;
  }
}

const LOCKED = 120;
const locks = new Set<string>();
/** Runs `job` only if nobody else is running it, so a double tap can't book twice. */
export async function once<T>(key: string, job: () => Promise<T>): Promise<T | "busy"> {
  const db = redis();
  if (db) {
    if ((await command(db, "SET", key, "1", "NX", "EX", LOCKED)) !== "OK") return "busy";
  } else {
    if (locks.has(key)) return "busy";
    locks.add(key); // before the first wait, so two taps on this server can't both pass
    try {
      await mkdir(folder(), { recursive: true, mode: 0o700 });
      await (await open(file(key), "wx", 0o600)).close();
    } catch {
      // Another server has it. A lock left behind by a crash counts for two minutes only.
      const made = await stat(file(key)).catch(() => null);
      if (made && Date.now() - made.mtimeMs > LOCKED * 1000) await rm(file(key), { force: true });
      locks.delete(key);
      return "busy";
    }
  }
  try {
    return await job();
  } finally {
    locks.delete(key);
    if (db) await command(db, "DEL", key).catch(() => {});
    else await rm(file(key), { force: true });
  }
}

/** Like `once`, but waits for its turn. "busy" only after `wait` milliseconds. */
export async function inTurn<T>(key: string, job: () => Promise<T>, wait = 25_000): Promise<T | "busy"> {
  for (const until = Date.now() + wait; ; ) {
    const done = await once(key, job);
    if (done !== "busy" || Date.now() > until) return done;
    await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 90));
  }
}
export async function forget(key: string) {
  const db = redis();
  if (db) await command(db, "DEL", key);
  else await rm(file(key), { force: true });
}

/** One short row per lead, so the team's pages don't have to open every report. */
export async function saveRow(id: string, row: unknown) {
  const db = redis();
  if (db) await command(db, "HSET", "lead-rows", id, JSON.stringify(row)).catch((e) => console.error("Saving failed", e instanceof Error ? e.message : e));
  // Without a database the lead's own file is enough.
}
/** Every saved lead. `toRow` shortens a full lead when there is no database. Throws when the database can't be reached. */
export async function allRows<Full, Row>(toRow: (full: Full) => Row): Promise<Row[]> {
  const db = redis();
  if (db) return ((await command(db, "HVALS", "lead-rows")) as string[]).map((t) => JSON.parse(t) as Row);
  const names = await readdir(folder()).catch(() => []);
  const all = await Promise.all(names.filter((n) => /^lead-[\w-]+\.json$/.test(n)).map((n) => read<Full>(n.slice(0, -5))));
  return all.flatMap((r) => (r ? [toRow(r)] : []));
}
export const storeKind = () => (redis() ? "database" : process.env.VERCEL ? "none" : "folder");
