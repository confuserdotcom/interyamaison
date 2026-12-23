"use client";
import { type RefObject, useEffect, useRef } from "react";
import { replayEarlyTaps } from "@/lib/earlyTaps";

/**
 * Taps made on this element before React was ready are carried out now (lib/earlyTaps.ts). The element
 * also needs `data-early` in its markup, or nothing is kept. Any new server-drawn button that only
 * works with React wants both; a link does not, the browser follows it by itself.
 */
export function useEarlyTaps(ref: RefObject<Element | null>, skip?: () => boolean) {
  const ask = useRef(skip);
  useEffect(() => { if (ref.current) void replayEarlyTaps(ref.current, ask.current); }, [ref]);
}
