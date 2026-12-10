/**
 * Report an error a page caught (error.tsx, global-error.tsx) to Sentry, when Sentry is on.
 *
 * An error from a server component carries a `digest`: the server already reported it
 * (instrumentation.ts, onRequestError), so it is not sent twice. Reporting must never break
 * the error page itself, so every failure here is swallowed.
 */
export function report(error: unknown) {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  if (error instanceof Error && "digest" in error && error.digest) return;
  import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error)).catch(() => {});
}
