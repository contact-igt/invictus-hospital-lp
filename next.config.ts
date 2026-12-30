import type { NextConfig } from "next";
// The hospital ads site is deployed from its own repo. There, the home page opens the ads audit.
// Vercel sets this name by itself. The website audit's own site keeps its home page.
const adsSite = process.env.VERCEL_GIT_REPO_SLUG === "invictus-hospital-lp";
const config: NextConfig = { serverExternalPackages: ["undici"], poweredByHeader: false, redirects: async () => [...(adsSite ? [{ source: "/", destination: "/hospital-ads", permanent: false }] : []), { source: "/admin", destination: "/team", permanent: false }, { source: "/team/appointments", destination: "/team/calls", permanent: false }],
  turbopack: { root: import.meta.dirname } };
export default config;
