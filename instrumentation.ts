import type { Instrumentation } from "next";
import { sentryOptions } from "@/lib/observability/sentry";

/**
 * Error reporting with Sentry, only on deployments that have a DSN.
 * The SDK is loaded on demand, so a site without Sentry carries none of it.
 * Client data is scrubbed before anything leaves (lib/observability/scrub.ts).
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export async function register() {
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init({
    ...sentryOptions(dsn, process.env.VERCEL_ENV ?? "development", process.env.VERCEL_GIT_COMMIT_SHA),
    // Node emits this loader advisory through console.error on cold starts.
    // Only exclude that exact runtime warning. Keep request and database errors.
    ignoreErrors: [/^\(node:\d+\) ExperimentalWarning: vm\.USE_MAIN_CONTEXT_DEFAULT_LOADER is an experimental feature and might change at any time(?:\n\(Use .*?\))?$/],
    // A server console.error is a failure someone must see: a card payment refused because the
    // database failed, a rate check that failed, the cron's money checks. Without this, Sentry
    // keeps them only as breadcrumbs and nobody is told (CON-222). The text goes through scrubEvent.
    integrations: (defaults) => [...defaults, Sentry.captureConsoleIntegration({ levels: ["error"] })],
  });
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
