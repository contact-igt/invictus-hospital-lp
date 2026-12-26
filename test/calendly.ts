// A stand-in for Calendly, so tests and local trials never make a real booking.
// By hand: npx tsx test/calendly.ts 4010, then set CALENDLY_API_URL=http://127.0.0.1:4010
import http from "node:http";
import type { AddressInfo } from "node:net";

export type FakeCalendly = {
  url: string;
  /** Set to change how it behaves. */
  mode: "ok" | "taken" | "error" | "silent";
  booked: Record<string, any>[];
  tokens: Set<string>;
  /** The visitor moves or cancels the newest booking, or the one named. A move makes a new booking, as Calendly does. */
  move: (to: string, uri?: string) => { old: string; now: string };
  cancel: (uri?: string, reason?: string) => string;
  /** Someone books straight in Calendly. */
  direct: (start: string, email: string) => string;
  active: () => string[];
  clear: () => void;
  /** Cancelling through the API is refused while this is set. */
  stuck: boolean;
  reasons: string[];
  close: () => void;
};
const API = "https://api.calendly.com";

export async function startCalendly(port = 0): Promise<FakeCalendly> {
  const taken = new Set<string>();
  type Ev = { start: string; end: string; status: string; kind: string; rescheduled?: boolean; next?: string; old?: string; reason?: string; by?: string; email?: string };
  const events = new Map<string, Ev>();
  let n = 0;
  const uriOf = (id: string) => `${API}/scheduled_events/ev${id}/invitees/in${id}`;
  const idOf = (uri: string) => uri.match(/ev(\d+)/)![1];
  const make = (start: string, more: Partial<Ev> = {}) => {
    const id = String(++n);
    events.set(id, { start, end: new Date(Date.parse(start) + 30 * 60_000).toISOString(), status: "active", kind: "google_conference", ...more });
    return id;
  };
  const invitee = (id: string) => {
    const e = events.get(id)!;
    return { uri: uriOf(id), event: `${API}/scheduled_events/ev${id}`, status: e.status, reschedule_url: `https://calendly.com/reschedulings/in${id}`, rescheduled: !!e.rescheduled, new_invitee: e.next ?? null, old_invitee: e.old ?? null, ...(e.status === "canceled" ? { cancellation: { canceled_by: "x", reason: e.reason ?? "", canceler_type: e.by ?? "invitee" } } : {}) };
  };
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    fake.tokens.add(req.headers.authorization ?? "");
    const url = new URL(req.url ?? "/", "http://x");
    const send = (o: object, code = 200) => void res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(o));
    if (fake.mode === "error") return send({ message: "Down" }, 503);
    if (url.pathname === "/event_type_available_times") {
      // Weekdays at 11:30, 2:00 and 5:00 in Chennai
      const collection = [];
      for (let t = Date.parse(url.searchParams.get("start_time")!.slice(0, 10)); t < Date.parse(url.searchParams.get("end_time")!); t += 86_400_000) {
        for (const clock of ["06:00", "08:30", "11:30"]) {
          const iso = `${new Date(t).toISOString().slice(0, 10)}T${clock}:00.000Z`;
          if (![0, 6].includes(new Date(t).getUTCDay()) && iso > url.searchParams.get("start_time")! && iso < url.searchParams.get("end_time")! && !taken.has(iso)) collection.push({ status: "available", start_time: iso.replace(".000", "") });
        }
      }
      return send({ collection });
    }
    if (url.pathname.startsWith("/event_types/")) return send({ resource: { duration: 30, locations: [{ kind: "google_conference" }], custom_questions: [{ name: "Your website", position: 0, enabled: true, required: true }, { name: "Anything else?", position: 1, enabled: true, required: false }] } });
    if (url.pathname === "/invitees" && req.method === "POST") {
      const b = JSON.parse(body);
      if (fake.mode === "silent") return void res.destroy();
      const start = new Date(b.start_time).toISOString();
      if (fake.mode === "taken") taken.add(start);
      if (taken.has(start)) return send({ message: "The time slot is not available" }, 404);
      taken.add(start);
      fake.booked.push(b);
      return send({ resource: invitee(make(start, { kind: b.location?.kind ?? "google_conference", email: b.invitee.email })) }, 201);
    }
    const id = url.pathname.match(/^\/scheduled_events\/ev(\d+)/)?.[1] ?? "", e = events.get(id);
    if (e && url.pathname.endsWith("/cancellation") && req.method === "POST") {
      if (fake.stuck) return send({ message: "You are not allowed to cancel this event" }, 403);
      if (e.status === "canceled") return send({ message: "Event is already canceled" }, 403);
      fake.reasons.push(JSON.parse(body).reason);
      Object.assign(e, { status: "canceled", by: "host" });
      taken.delete(e.start);
      return send({ resource: {} }, 201);
    }
    if (e && url.pathname.includes("/invitees/")) return send({ resource: invitee(id) });
    if (e) return send({ resource: { start_time: e.start, end_time: e.end, status: e.status, event_type: `${API}/event_types/ABC`, location: { type: e.kind, join_url: e.kind === "google_conference" ? `https://calendly.com/events/ev${id}/google_meet` : null }, calendar_event: { kind: "google", external_id: "x" } } });
    send({ message: "Not found" }, 404);
  });
  const fake: FakeCalendly = {
    url: "", mode: "ok", booked: [], tokens: new Set(),
    stuck: false, reasons: [],
    move: (to, uri = uriOf(String(n))) => {
      const old = events.get(idOf(uri))!;
      const id = make(to, { old: uri, email: old.email });
      Object.assign(old, { status: "canceled", rescheduled: true, next: uriOf(id) });
      return { old: uri, now: uriOf(id) };
    },
    cancel: (uri = uriOf(String(n)), reason = "") => (Object.assign(events.get(idOf(uri))!, { status: "canceled", reason }), uri),
    direct: (start, email) => uriOf(make(start, { email })),
    clear: () => (taken.clear(), events.clear()), active: () => [...events.values()].filter((e) => e.status === "active").map((e) => e.start), close: () => void server.close(),
  };
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}

if (process.argv[1]?.endsWith("test/calendly.ts") && process.argv[2]) console.log("Stand-in for Calendly at", (await startCalendly(Number(process.argv[2]))).url);
