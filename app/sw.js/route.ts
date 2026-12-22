import { workerSource } from "@/lib/sw/worker";

// Written once per build: every deploy is a new worker, so phones drop the old code (ADR 0032).
export const dynamic = "force-static";

// the commit names the deploy for a person reading the script; the build time makes two builds of one commit differ
const VERSION = `${(process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7)}-${Date.now().toString(36)}`;

/**
 * The public site's service worker. Switched off unless NEXT_PUBLIC_SW_ENABLED is "1": then this
 * serves the off switch, which deletes what the worker kept and unregisters it (CON-381).
 */
export function GET() {
  return new Response(workerSource(process.env.NEXT_PUBLIC_SW_ENABLED === "1", VERSION), {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache, no-store, must-revalidate" },
  });
}
