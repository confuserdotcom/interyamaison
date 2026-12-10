import type { BrowserOptions, Breadcrumb } from "@sentry/nextjs";
import { scrubEvent } from "./scrub";

/**
 * The one set of Sentry options, shared by the server (instrumentation.ts) and the browser
 * (instrumentation-client.ts), so both scrub client data the same way (CON-105).
 * `release` ties an error to the deploy that made it; Vercel sets the commit sha.
 *
 * Sentry 11 collects almost everything by default (cookies, bodies, query strings, local
 * variables in stack frames, database query values). Each is switched off here; `scrubEvent`
 * is the second net for what a message or breadcrumb still carries.
 */
export function sentryOptions(dsn: string, environment: string, release: string | undefined) {
  return {
    dsn,
    environment,
    release,
    tracesSampleRate: 0.1,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent", "accept-language", "content-type"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      // a local variable can hold a client's name, phone or order; the trace keeps file and line
      stackFrameVariables: false,
      databaseQueryData: false,
      queues: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      graphQL: { document: false, variables: false },
    },
    beforeSend: scrubEvent,
    beforeSendTransaction: scrubEvent,
    // console.log lines often print form data; keep only console errors
    beforeBreadcrumb: (b: Breadcrumb) => (b.category === "console" && b.level !== "error" ? null : b),
  } satisfies BrowserOptions;
}
