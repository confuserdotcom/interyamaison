// Sends one event to PostHog (EU) when this deployment has a project key; otherwise nothing.
// Browser only. No cookie, no localStorage: the id lives in memory for this page load.
import { doorShut } from "@/lib/door";
import type { Event } from "./events";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com").replace(/\/$/, "");
// which deployment sent it (production, preview, development; "local" off Vercel). Events like
// studio_perf carry no address, so without this a preview visit would count in the production
// baselines (CON-62). Vercel sets NEXT_PUBLIC_VERCEL_ENV on every build.
const ENV = process.env.NEXT_PUBLIC_VERCEL_ENV || "local";
let id: string | null = null;

export const analyticsOn = () => !!KEY;

export function capture(e: Event | null) {
  if (!KEY || !e || typeof window === "undefined" || doorShut()) return;
  id ??= crypto.randomUUID();
  const body = JSON.stringify({
    api_key: KEY,
    event: e.name,
    distinct_id: id,
    timestamp: new Date().toISOString(),
    // no person profile: PostHog keeps the event, never builds a person from it
    properties: { ...e.props, $process_person_profile: false, $lib: "interya-web", env: ENV },
  });
  try {
    // text/plain needs no preflight, and a beacon survives the page closing
    if (navigator.sendBeacon?.(`${HOST}/i/v0/e/`, new Blob([body], { type: "text/plain" }))) return;
    void fetch(`${HOST}/i/v0/e/`, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
  } catch {
    // counting must never break the page
  }
}
