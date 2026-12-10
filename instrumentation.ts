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
  Sentry.init(sentryOptions(dsn, process.env.VERCEL_ENV ?? "development", process.env.VERCEL_GIT_COMMIT_SHA));
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
