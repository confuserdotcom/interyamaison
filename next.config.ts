import type { NextConfig } from "next";

/**
 * Set MAINTENANCE_MODE=1 in the Vercel project and redeploy: every page then
 * leads to the maintenance page, until the variable is removed again.
 */
const maintenance = process.env.MAINTENANCE_MODE === "1";

const config: NextConfig = {
  // one drawn 404 for every address that matches nothing (the root layout sits under [lang])
  experimental: { globalNotFound: true },
  // the PDF renderer runs as plain Node code, and the fonts it embeds ship with the admin's functions
  serverExternalPackages: ["@react-pdf/renderer", "web-push"],
  outputFileTracingIncludes: { "/admin/**": ["./lib/pdf/fonts/**"], "/suivi/**": ["./lib/pdf/fonts/**"] },
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      {
        // the client's pay and tracking pages: their address is a secret, so it never leaves in a Referer header
        source: "/:area(payer|suivi)/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
  async redirects() {
    if (maintenance)
      return [
        { source: "/en", destination: "/en/maintenance", permanent: false },
        { source: "/en/:path((?!maintenance).*)", destination: "/en/maintenance", permanent: false },
        { source: "/:path((?!en/|fr/maintenance|admin|payer/|suivi/|api/cmi/|_next/|photos/|favicon|icon|robots|sitemap).*)", destination: "/fr/maintenance", permanent: false },
      ];
    return [{ source: "/", destination: "/fr", permanent: false }];
  },
};

export default config;
