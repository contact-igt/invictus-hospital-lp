// A small made-up hospital website with known mistakes.
import http from "node:http";
import type { AddressInfo } from "node:net";

const layout = (o: { title?: string; tel?: string; wa?: string; hours?: string; body: string; viewport?: boolean; desc?: boolean }) => `<!doctype html><html><head>
${o.title === "" ? "" : `<title>${o.title ?? "City Care Hospital"}</title>`}
${o.desc === false ? "" : '<meta name="description" content="City Care Hospital">'}
${o.viewport === false ? "" : '<meta name="viewport" content="width=device-width">'}</head><body>
<header><span>Mon–Sat: ${o.hours ?? "9:30 AM – 7:00 PM"}</span><a href="tel:${o.tel ?? "+9198765-43210"}">Call</a>
<nav><a href="#">Eye Care</a><a href="/cataract/">Cataract</a><a href="/lab/">Lab</a></nav>
<a href="${o.wa ?? "https://wa.me/9198765-43210"}">WhatsApp</a></header>
<main>${o.body}</main>
<footer><a href="/home-sample-collection/">Home Collection</a><a href="/home-sample-collection/">Corneal Transplantation</a><p>1000+ Google Reviews</p></footer></body></html>`;
const filler = "<p>" + "Our team looks after patients from across the district every day. ".repeat(6) + "</p>";

export function startSite() {
  const pages: Record<string, string> = {
    "/": layout({ body: `<h1>City Care</h1>${filler}<p>2K+ Five-Star Google Reviews</p><a href="/gone/">Old offer</a><a href="#">Read the leaflet</a><form><input type="text"><input type="tel"></form><img src="a.png">` }),
    "/cataract/": layout({ title: "Cataract surgery", body: `<h1>Painless cataract surgery</h1>${filler}<p>Best eye hospital in town</p>` }),
    "/lab/": layout({ title: "Lab tests", tel: "+919000000001", wa: "https://wa.me/919876543210", hours: "9 AM – 5 PM", body: `${filler}`, desc: false }),
    "/home-sample-collection/": layout({ title: "Home sample collection", body: `<h1>Home sample collection</h1>${filler}` }),
    "/secret/": layout({ title: "Private", body: "<h1>Private</h1>" }),
  };
  const hits: string[] = [];
  const server = http.createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    hits.push(path);
    if (path === "/robots.txt") return void res.setHeader("content-type", "text/plain").end("User-agent: *\nDisallow: /secret/\n");
    if (path === "/sitemap.xml") {
      const base = `http://${req.headers.host}`;
      return void res.setHeader("content-type", "application/xml").end(`<urlset>${["/", "/cataract/", "/secret/"].map((p) => `<url><loc>${base}${p}</loc></url>`).join("")}</urlset>`);
    }
    const html = pages[path];
    res.statusCode = html ? 200 : 404;
    res.setHeader("content-type", "text/html").end(html ?? "Not found");
  });
  return new Promise<{ url: string; hits: string[]; close: () => void }>((ok) =>
    server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, hits, close: () => server.close() })),
  );
}
