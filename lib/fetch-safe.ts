// Visitors type any address they like, so every request is checked to make sure
// it goes to a public website and never to this server's own network.
import dns from "node:dns";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

const allowPrivate = () => process.env.AUDIT_ALLOW_PRIVATE === "1"; // tests only

const blocked = new net.BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(ip, bits, "ipv4");
for (const [ip, bits] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001:db8::", 32],
  ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(ip, bits, "ipv6");

export function isPrivateAddress(ip: string): boolean {
  const mapped = ip.match(/^::ffff:(.+)$/i);
  if (mapped) {
    if (net.isIPv4(mapped[1])) return blocked.check(mapped[1], "ipv4");
    return true;
  }
  return blocked.check(ip, net.isIPv6(ip) ? "ipv6" : "ipv4");
}

// The check runs at the moment of connecting, so a name can't pass the check
// and then switch to a private address.
const agent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) return callback(err, "", 4);
        const list = addresses as dns.LookupAddress[];
        if (!list.length || (!allowPrivate() && list.some((a) => isPrivateAddress(a.address)))) {
          return callback(new Error("Address is not a public website"), "", 4);
        }
        if ((options as { all?: boolean }).all) {
          return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
        }
        callback(null, list[0].address, list[0].family);
      });
    },
  },
  headersTimeout: 12_000,
  bodyTimeout: 12_000,
});

export function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only web addresses can be checked");
  if (url.username || url.password) throw new Error("Addresses with a login can't be checked");
  if (allowPrivate()) return;
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("Only standard web addresses can be checked");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) ? isPrivateAddress(host) : !host.includes(".") || /\.(local|internal|localhost)$/i.test(host)) {
    throw new Error("Address is not a public website");
  }
}

export type Fetched = { status: number; url: string; type: string; body: string; bytes: number; ms: number };

const MAX_BYTES = 3_000_000;

export async function fetchSafe(address: string, signal?: AbortSignal): Promise<Fetched> {
  let url = new URL(address);
  const started = Date.now();
  for (let hop = 0; hop < 6; hop++) {
    assertPublicUrl(url);
    const timeout = AbortSignal.timeout(12_000);
    const res = await undiciFetch(url, {
      dispatcher: agent,
      redirect: "manual",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; InvictusWebsiteAudit/1.0; +https://www.invictusglobaltech.com)",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5",
        "accept-language": "en-IN,en;q=0.9",
      },
    });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      await res.body?.cancel();
      url = new URL(next, url);
      continue;
    }
    const ms = Date.now() - started;
    const type = res.headers.get("content-type") ?? "";
    let body = "";
    let bytes = 0;
    if (res.body && /html|xml|text/.test(type)) {
      const decoder = new TextDecoder();
      for await (const chunk of res.body) {
        bytes += chunk.byteLength;
        body += decoder.decode(chunk, { stream: true });
        if (bytes > MAX_BYTES) break;
      }
    } else {
      await res.body?.cancel();
    }
    return { status: res.status, url: url.href, type, body, bytes, ms };
  }
  throw new Error("Too many redirects");
}
