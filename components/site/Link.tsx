"use client";

import NextLink from "next/link";
import { useState, useSyncExternalStore, type ComponentProps, type FocusEvent, type MouseEvent, type TouchEvent } from "react";
import { prefetchPolicy, type ConnectionHints, type PrefetchPolicy } from "@/lib/prefetchPolicy";

/**
 * next/link for the public site, with prefetch that fits the connection (CON-378).
 *
 * On a desktop with a good or unknown connection, visible links
 * prefetch their page. On phones, Save-Data, 2g/3g or a weak 4G: a link prefetches only once the visitor
 * reaches for it (touch, hover, keyboard focus), so the photos on screen get the bandwidth first.
 * The rule itself is `lib/prefetchPolicy.ts`.
 */

type Connection = ConnectionHints & EventTarget;
const connection = () => (typeof navigator === "undefined" ? undefined : (navigator as Navigator & { connection?: Connection }).connection);

// one listener for the whole page, however many links it has
const listeners = new Set<() => void>();
// Next also preloads the destination's main image. Wait for intent on small or touch screens.
const mobile = typeof window === "undefined" ? null : window.matchMedia?.("(max-width: 900px), (pointer: coarse)");
const read = (): PrefetchPolicy => mobile?.matches ? "intent" : prefetchPolicy(connection());
function subscribe(cb: () => void) {
  const c = connection();
  if (listeners.size === 0) {
    c?.addEventListener?.("change", onChange);
    mobile?.addEventListener?.("change", onChange);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) {
      c?.removeEventListener?.("change", onChange);
      mobile?.removeEventListener?.("change", onChange);
    }
  };
}
function onChange() {
  for (const cb of listeners) cb();
}
// Server and hydration render as "intent" (no prefetch): a weak phone never starts a viewport prefetch
// it should not have. On a good connection the links switch to viewport right after hydration, the
// moment Next would have started them anyway.
const onServer = (): PrefetchPolicy => "intent";

export function usePrefetchPolicy(): PrefetchPolicy {
  return useSyncExternalStore(subscribe, read, onServer);
}

type Props = ComponentProps<typeof NextLink>;

export default function Link({ prefetch, onMouseEnter, onTouchStart, onFocus, ...rest }: Props) {
  const policy = usePrefetchPolicy();
  const [reached, setReached] = useState(false);
  // a link that chose its own prefetch keeps it
  if (prefetch !== undefined) return <NextLink prefetch={prefetch} onMouseEnter={onMouseEnter} onTouchStart={onTouchStart} onFocus={onFocus} {...rest} />;
  const wait = policy === "intent" && !reached;
  return (
    <NextLink
      {...rest}
      // null is Next's default ("auto"); false stops both viewport and hover prefetch until intent
      prefetch={wait ? false : null}
      onMouseEnter={(e: MouseEvent<HTMLAnchorElement>) => { if (wait) setReached(true); onMouseEnter?.(e); }}
      onTouchStart={(e: TouchEvent<HTMLAnchorElement>) => { if (wait) setReached(true); onTouchStart?.(e); }}
      onFocus={(e: FocusEvent<HTMLAnchorElement>) => { if (wait) setReached(true); onFocus?.(e); }}
    />
  );
}
