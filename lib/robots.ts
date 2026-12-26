// Reads robots.txt the way Google describes: the most specific agent group applies,
// the longest matching rule wins, and Allow wins a tie.
type Rule = { allow: boolean; path: string };
export type Robots = { sitemaps: string[]; allows: (agent: string, path: string) => boolean };

function matches(rule: string, path: string): boolean {
  const end = rule.endsWith("$");
  const body = (end ? rule.slice(0, -1) : rule).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*?");
  return new RegExp(`^${body}${end ? "$" : ""}`).test(path);
}

export function parseRobots(txt: string): Robots {
  const groups = new Map<string, Rule[]>();
  const sitemaps: string[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const line of txt.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*(user-agent|allow|disallow|sitemap)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "sitemap") sitemaps.push(m[2]);
    else if (key === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      agents.push(m[2].toLowerCase());
      if (!groups.has(m[2].toLowerCase())) groups.set(m[2].toLowerCase(), []);
    } else {
      inRules = true;
      if (m[2]) for (const a of agents) groups.get(a)!.push({ allow: key === "allow", path: m[2] });
    }
  }
  return {
    sitemaps,
    allows(agent, path) {
      const rules = groups.get(agent.toLowerCase()) ?? groups.get("*") ?? [];
      let best: Rule | null = null;
      for (const r of rules) {
        if (!matches(r.path, path)) continue;
        if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
      }
      return best ? best.allow : true;
    },
  };
}
