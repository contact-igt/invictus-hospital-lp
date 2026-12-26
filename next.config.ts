import type { NextConfig } from "next";
const config: NextConfig = { serverExternalPackages: ["undici"], poweredByHeader: false, redirects: async () => [{ source: "/admin", destination: "/team", permanent: false }],
  turbopack: { root: import.meta.dirname } };
export default config;
