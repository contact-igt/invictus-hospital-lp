// Team tool. One site:   npm run audit -- example.com
//            A list:     npm run audit -- sites.txt   (one address per line)
// Add an industry at the end to use its checks: health (default), estate, shop, edu, fit, food, other
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { auditSite, short, toMessage, type Report } from "../lib/audit";
import { toIndustry } from "../lib/industries";

const input = process.argv[2];
const industry = toIndustry(process.argv[3]);
if (!input) {
  console.error("Give a website address or a .txt file with one address per line.");
  process.exit(1);
}
const sites = existsSync(input) ? readFileSync(input, "utf8").split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#")) : [input];

const markdown = (r: Report) => `# Website audit: ${new URL(r.site).host}

${r.pagesChecked} pages checked on ${new Date(r.checkedAt).toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" })}

${(["fix", "check"] as const).map((level) => {
  const list = r.findings.filter((f) => f.level === level);
  return `## ${level === "fix" ? "Fix now" : "Review"}\n\n${list.length ? list.map((f) => `- **${f.title}** (${f.area})\n  ${f.detail}\n  Pages: ${f.pages.slice(0, 6).map(short).join(", ")}${f.pages.length > 6 ? ` and ${f.pages.length - 6} more` : ""}`).join("\n") : "Nothing found."}`;
}).join("\n\n")}

## Passed

${r.passed.map((p) => `- ${p}`).join("\n")}
${r.notes.length ? `\n## Notes\n\n${r.notes.map((n) => `- ${n}`).join("\n")}\n` : ""}
## Message to send

${toMessage(r)}
`;

mkdirSync("reports", { recursive: true });
for (const site of sites) {
  try {
    const r = await auditSite(site, { industry, maxPages: 100, deadlineMs: 180_000 });
    const file = `reports/${new URL(r.site).host.replace(/[^a-z0-9.-]/gi, "-")}.md`;
    writeFileSync(file, markdown(r));
    const fix = r.findings.filter((f) => f.level === "fix").length;
    console.log(`${site}: ${r.pagesChecked} pages, ${fix} to fix, ${r.findings.length - fix} to review. Saved ${file}`);
  } catch (e) {
    console.log(`${site}: could not be checked (${e instanceof Error ? e.message : e})`);
  }
}
