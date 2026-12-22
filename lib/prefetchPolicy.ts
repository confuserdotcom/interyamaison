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
// Mbps. Only a clearly slow line counts: a Chrome that has not measured the network yet reports a
// default of about 1.5 (headless Chrome on a fast line said 1.45 to 1.75), the same as a slow 4G
// (1.6 Mbps throttled: 1.55 to 1.7). A 1.6 line stopped prefetch on good connections and broke CI (PR #464).
// Below 1 Mbps the reading is real and the line is too slow to share with other pages' downloads.
const WEAK_DOWNLINK = 1;

export function prefetchPolicy(c: ConnectionHints | null | undefined): PrefetchPolicy {
  if (!c) return "viewport";
  if (c.saveData === true) return "intent";
  if (typeof c.effectiveType === "string" && SLOW_TYPES.has(c.effectiveType)) return "intent";
  // 0 means "not known yet" or offline in Chrome: no reason to change anything
  if (typeof c.downlink === "number" && c.downlink > 0 && c.downlink < WEAK_DOWNLINK) return "intent";
  return "viewport";
}
