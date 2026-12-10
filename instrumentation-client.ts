/**
 * Browser error reporting, only when NEXT_PUBLIC_SENTRY_DSN is set at build time.
 * Loaded after the page, so it never delays the first paint; without a DSN nothing loads.
 * Client data is scrubbed before anything leaves (lib/observability/scrub.ts).
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Promise.all([import("@sentry/nextjs"), import("@/lib/observability/sentry")]).then(([Sentry, { sentryOptions }]) =>
    Sentry.init(sentryOptions(dsn, process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development", process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA)),
  );
}
