import type { Instrumentation } from "next";

/**
 * Error reporting with Sentry, only on deployments that have a DSN.
 * The SDK is loaded on demand, so a site without Sentry carries none of it.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export async function register() {
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init({ dsn, environment: process.env.VERCEL_ENV ?? "development", tracesSampleRate: 0.1 });
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
