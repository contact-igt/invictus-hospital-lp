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
  move: (to: string) => void;
  cancel: () => void;
  close: () => void;
};
const API = "https://api.calendly.com";

export async function startCalendly(port = 0): Promise<FakeCalendly> {
  const taken = new Set<string>();
  let event = { start_time: "", end_time: "", status: "active", location: { type: "google_conference" } };
  let status = "active";
  const invitee = () => ({ uri: `${API}/scheduled_events/ev1/invitees/in1`, event: `${API}/scheduled_events/ev1`, status, reschedule_url: "https://calendly.com/reschedulings/in1" });
  const at = (start: string) => ({ ...event, start_time: start, end_time: new Date(Date.parse(start) + 30 * 60_000).toISOString() });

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
      event = at(start);
      status = "active";
      return send({ resource: invitee() }, 201);
    }
    if (url.pathname === "/scheduled_events/ev1") return send({ resource: event });
    if (url.pathname === "/scheduled_events/ev1/invitees/in1") return send({ resource: invitee() });
    send({ message: "Not found" }, 404);
  });
  const fake: FakeCalendly = {
    url: "", mode: "ok", booked: [], tokens: new Set(),
    move: (to) => void (event = at(to)), cancel: () => void (status = "canceled"), close: () => void server.close(),
  };
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}

if (process.argv[1]?.endsWith("test/calendly.ts") && process.argv[2]) console.log("Stand-in for Calendly at", (await startCalendly(Number(process.argv[2]))).url);
