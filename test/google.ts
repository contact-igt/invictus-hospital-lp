// A stand-in for Google's sign-in and calendar, so tests and local trials never touch a real calendar.
import http from "node:http";
import type { AddressInfo } from "node:net";

export type FakeGoogle = {
  url: string;
  /** `ended`: the connection was taken away. */
  mode: "ok" | "down" | "ended";
  email: string; scope: string;
  events: Map<string, Record<string, any>>;
  /** Events that are really on the calendar. */
  live: () => Record<string, any>[];
  asked: string[]; revoked: string[];
  /** Changes that Google would email to the guests. */
  told: string[];
  close: () => void;
};
export const EVENTS_SCOPE = "https://www.googleapis.com/auth/calendar.events";

export async function startGoogle(port = 0): Promise<FakeGoogle> {
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const url = new URL(req.url ?? "/", "http://x");
    const send = (o: object, code = 200) => void res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(o));
    fake.asked.push(`${req.method} ${url.pathname}`);
    // Stands in for Google's sign-in page and says yes at once.
    if (url.pathname === "/o/oauth2/v2/auth") return void res.writeHead(302, { location: `${url.searchParams.get("redirect_uri")}?code=good&state=${encodeURIComponent(url.searchParams.get("state")!)}` }).end();
    if (url.pathname === "/revoke") return fake.revoked.push(new URLSearchParams(body).get("token")!), send({});
    if (url.pathname === "/token") {
      const q = new URLSearchParams(body);
      if (fake.mode === "ended") return send({ error: "invalid_grant" }, 400);
      const id = Buffer.from(JSON.stringify({ email: fake.email, email_verified: true })).toString("base64url");
      return send({ access_token: "short", expires_in: 3600, scope: `openid email ${fake.scope}`, ...(q.get("grant_type") === "authorization_code" ? { refresh_token: "very-secret-refresh", id_token: `x.${id}.x` } : {}) });
    }
    if (fake.mode === "down") return send({ error: "down" }, 503);
    if (fake.mode === "ended") return send({ error: "x" }, 401);
    if (req.method === "GET" && url.pathname.endsWith("/events")) {
      const from = Date.parse(url.searchParams.get("timeMin")!), to = Date.parse(url.searchParams.get("timeMax")!);
      const at = (t: { dateTime?: string; date?: string }) => Date.parse(t.dateTime ?? `${t.date}T00:00:00+05:30`);
      const all = fake.live().filter((e) => at(e.start) < to && at(e.end) > from), skip = Number(url.searchParams.get("pageToken") ?? 0);
      return send({ items: all.slice(skip, skip + 2), ...(all.length > skip + 2 ? { nextPageToken: String(skip + 2) } : {}) });
    }
    const tell = () => void (url.searchParams.get("sendUpdates") === "all" && fake.told.push(req.method!));
    const id = url.pathname.match(/\/events\/(\w+)$/)?.[1];
    const linked = (e: Record<string, any>) => {
      if (e.conferenceData?.createRequest) e.hangoutLink = "https://meet.google.com/abc-defg-hij";
      if (e.conferenceData === null) delete e.hangoutLink;
      return e;
    };
    if (req.method === "POST") {
      const b = JSON.parse(body), key = b.id ?? `auto${fake.events.size}`;
      if (fake.events.has(key)) return send({ error: "duplicate" }, 409);
      fake.events.set(key, linked({ ...b, id: key }));
      tell();
      return send(fake.events.get(key)!);
    }
    const e = id ? fake.events.get(id) : undefined;
    if (!e) return send({ error: "notFound" }, 404);
    if (req.method === "PATCH") return tell(), send(linked(Object.assign(e, JSON.parse(body))));
    if (req.method === "DELETE") {
      if (e.status === "cancelled") return send({ error: "deleted" }, 410);
      e.status = "cancelled";
      tell();
      return void res.writeHead(204).end();
    }
    send(e);
  });
  const fake: FakeGoogle = {
    url: "", mode: "ok", email: "owner@example.com", scope: EVENTS_SCOPE, events: new Map(), asked: [], revoked: [], told: [],
    live: () => [...fake.events.values()].filter((e) => e.status !== "cancelled"), close: () => void server.close(),
  };
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}
if (process.argv[1]?.endsWith("test/google.ts") && process.argv[2]) console.log("Stand-in for Google at", (await startGoogle(Number(process.argv[2]))).url);
