import type { NextConfig } from "next";

/**
 * Set MAINTENANCE_MODE=1 in the Vercel project and redeploy: every page then
 * leads to the maintenance page, until the variable is removed again.
 */
const maintenance = process.env.MAINTENANCE_MODE === "1";

const config: NextConfig = {
  // one drawn 404 for every address that matches nothing (the root layout sits under [lang])
  experimental: { globalNotFound: true },
  async redirects() {
    if (maintenance)
      return [
        { source: "/en", destination: "/en/maintenance", permanent: false },
        { source: "/en/:path((?!maintenance).*)", destination: "/en/maintenance", permanent: false },
        { source: "/:path((?!en/|fr/maintenance|admin|_next/|photos/|favicon|icon|robots|sitemap).*)", destination: "/fr/maintenance", permanent: false },
      ];
    return [{ source: "/", destination: "/fr", permanent: false }];
  },
};

export default config;
