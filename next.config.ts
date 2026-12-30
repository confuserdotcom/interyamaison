import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { DEVICE_SIZES } from "./lib/imageSrc";
import { roomsBase } from "./scripts/rooms/base.mjs";

/**
 * Set MAINTENANCE_MODE=1 in the Vercel project and redeploy: every page then
 * leads to the maintenance page, until the variable is removed again.
 */
const maintenance = process.env.MAINTENANCE_MODE === "1";

/** the address of the site before the domain (CON-116) */
const OLD_HOST = "interyamaison.vercel.app";

// Keep inline Next hydration and the embedded studio working on static pages.
const contentPolicy = "base-uri 'none'; object-src 'none'; frame-ancestors ";
const config: NextConfig = {
  poweredByHeader: false,
  // the 3D rooms: public/rooms/ on a laptop, storage on Vercel (CON-442)
  env: { NEXT_PUBLIC_ROOMS_BASE: roomsBase() },
  images: {
    formats: ["image/avif", "image/webp"],
    // one list, so the early fetch of the next picture (lib/imageSrc.ts optimizedUrl) asks for the same file
    deviceSizes: DEVICE_SIZES,
    qualities: [70, 78],
    // 31 days for a resized storage photo. The default is 4 hours, and each expiry downloads the original
    // again from Supabase, out of its monthly egress (CON-442). Safe because a storage photo never changes
    // under the same name: names carry a content hash or a random id.
    minimumCacheTTL: 31 * 24 * 3600,
    // product photos uploaded later live in Supabase public storage
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
  // one drawn 404 for every address that matches nothing (the root layout sits under [lang]);
  // photos are shrunk in the browser first; Vercel refuses request bodies over 4.5 MB anyway
  // dev only: the Next badge sat on the admin sidebar's collapse control (bottom-left) or the phone
  // tab bar's "Plus" (bottom-right). Build errors still show their overlay without it.
  devIndicators: false,
  // inlineCss (CON-352): the page's styles come inside its HTML, so a phone paints without waiting
  // for a stylesheet round trip. Measured on Lighthouse mobile: LCP 2.0–2.2 s -> 1.7–1.9 s on home,
  // catalogue and product. The cost: a first load's HTML is ~50 KB gzip larger (the styles also ride
  // in the React payload) and is not cached apart; see docs/perf/2026-12-20-con-352.md.
  experimental: { globalNotFound: true, serverActions: { bodySizeLimit: "4mb" }, inlineCss: true },
  // the PDF renderer runs as plain Node code, and the fonts it embeds ship with the admin's functions
  serverExternalPackages: ["@react-pdf/renderer", "web-push"],
  // the AR mirror files (CON-386) wear the studio's wood and brass scans
  outputFileTracingIncludes: { "/admin/**": ["./lib/pdf/fonts/**"], "/suivi/**": ["./lib/pdf/fonts/**"], "/ar/**": ["./public/materials/{oak,walnut,brushed}-*.webp"] },
  async headers() {
    return [
      {
        // a baseline for every page (CON-207); the admin and the pay pages below tighten it, and a later rule wins on the same header.
        // frame-ancestors 'self' instead of X-Frame-Options: easy to relax if the studio is ever embedded on a partner's site
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Content-Security-Policy", value: contentPolicy + "'self'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // the studio's textures and light, the shop's photos and the brand files: without this they answer
        // max-age=0 and a phone asks for each again on every visit (CON-352). Names carry no hash, so not
        // immutable: a day from the cache, then the old copy shows at once while a fresh one is fetched.
        source: "/:dir(materials|photos|catalog|brand|hero)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }],
      },
      {
        // the public service worker (ADR 0032): a prerendered file would be cached a year; a new deploy must reach phones at once
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
      {
        // the admin app's manifest and icons: re-read by the browser on page changes, so they come from its cache
        source: "/:file(admin-manifest\\.webmanifest|admin-icon-.*\\.png)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // not no-referrer: a form sent before the scripts load would then say "Origin: null", and Next
          // refuses it as forged, a 500 on an early tap. Other sites still get nothing (CON-324)
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: contentPolicy + "'none'" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      {
        // Private links can contain a design token or order reference. Same-origin
        // keeps server action submissions working even before hydration.
        source: "/:lang(fr|en)/:area(commande|design)/:id",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: contentPolicy + "'none'" },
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
          { key: "Content-Security-Policy", value: contentPolicy + "'none'" },
        ],
      },
    ];
  },
  /** the stand-ins' addresses, gone since CON-456: earlier orders and carts kept in browsers still ask for them */
  async rewrites() {
    const now = { "neon-standin-1": "neon-salam-pink", "neon-standin-2": "neon-logo-warm", "bois-standin-1": "tasseaux-chene-oak", "bois-standin-2": "claustra-moucharabieh-oak", "pp-standin-1": "papier-peint-arches-terracotta", "pp-standin-2": "papier-peint-zellige-green" };
    return Object.entries(now).map(([old, name]) => ({ source: `/catalog/${old}.jpg`, destination: `/catalog/pieces/${name}.jpg` }));
  },
  async redirects() {
    if (maintenance)
      return [
        { source: "/en", destination: "/en/maintenance", permanent: false },
        { source: "/en/:path((?!maintenance).*)", destination: "/en/maintenance", permanent: false },
        { source: "/:path((?!en/|fr/maintenance|admin|payer/|suivi/|api/cmi/|_next/|photos/|favicon|icon|robots|sitemap).*)", destination: "/fr/maintenance", permanent: false },
      ];
    // the address used before www.interya.ma still answers. Its public pages send people and search engines
    // to the real one, so links shared earlier count for it (CON-445). The admin, the API (Vercel's cron
    // does not follow redirects) and the clients' private links stay where they are.
    const real = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
    const moved = real && process.env.VERCEL_ENV === "production" && !real.includes(OLD_HOST)
      ? [{ source: "/:lang(fr|en)/:path*", has: [{ type: "host" as const, value: OLD_HOST }], destination: `${real}/:lang/:path*`, permanent: true }]
      : [];
    // permanent: French is the home page's address, and "/" passes everything it earns on to it
    // wallpaper is off the shop for now (HIDDEN_CATEGORIES, lib/shop/catalog.ts): its old links lead to the shop. Not permanent: it may come back
    const hidden = ["/:lang(fr|en)/catalogue/papier-peint", "/:lang(fr|en)/produit/:slug(papier-peint-.*)"].map((source) => ({ source, destination: "/:lang/catalogue", permanent: false }));
    return [...moved, ...hidden, { source: "/", destination: "/fr", permanent: true }];
  },
};

/**
 * Readable stack traces in Sentry (CON-105): with SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT set
 * in Vercel, the build uploads its source maps to Sentry and deletes them from the public files.
 * Without the token the build is exactly as before.
 */
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(config, { silent: !process.env.CI, telemetry: false, widenClientFileUpload: true, suppressOnRouterTransitionStartWarning: true })
  : config;
