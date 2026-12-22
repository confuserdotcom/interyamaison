/**
 * When links may prefetch the page they lead to (CON-378).
 *
 * "viewport": Next's default, every visible link fetches its page in the background, so a tap is instant.
 * "intent": a link fetches its page only when the visitor reaches for it (touch, hover, keyboard focus).
 *   On a weak connection the background fetches compete with the photos the visitor is looking at,
 *   so they wait until they are likely to be used.
 *
 * Input is the browser's Network Information API (`navigator.connection`, Chrome and Samsung Internet).
 * Safari and Firefox have none: they keep "viewport", today's behaviour.
 */
export type PrefetchPolicy = "viewport" | "intent";

export type ConnectionHints = { saveData?: boolean; effectiveType?: string; downlink?: number };

const SLOW_TYPES = new Set(["slow-2g", "2g", "3g"]);
// Mbps. Chrome calls a weak 4G "4g" all the same, so it only shows in downlink: under Lighthouse's slow-4G
// throttling (1.6 Mbps) Chrome reports 1.45 to 1.5. A normal 4G reports 2 to 10 (10 is the cap).
// A wrong guess either way costs little: "intent" still prefetches on touch, ~100 ms before the tap.
const WEAK_DOWNLINK = 1.6;

export function prefetchPolicy(c: ConnectionHints | null | undefined): PrefetchPolicy {
  if (!c) return "viewport";
  if (c.saveData === true) return "intent";
  if (typeof c.effectiveType === "string" && SLOW_TYPES.has(c.effectiveType)) return "intent";
  // 0 means "not known yet" or offline in Chrome: no reason to change anything
  if (typeof c.downlink === "number" && c.downlink > 0 && c.downlink < WEAK_DOWNLINK) return "intent";
  return "viewport";
}
