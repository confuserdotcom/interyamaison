/**
 * Browser error reporting, only when NEXT_PUBLIC_SENTRY_DSN is set at build time.
 * Loaded after the page, so it never delays the first paint; without a DSN nothing loads.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  import("@sentry/nextjs").then((Sentry) =>
    Sentry.init({ dsn, environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development", tracesSampleRate: 0.1 }),
  );
}
