"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hydrated } from "./hydration";

/**
 * Resolves once the new page is in place: the page fade is over and the browser has put the visitor
 * back where they were (after Back). The layer measures the page by jumping to its top for a moment:
 * done too early, the jump cancels the browser's own, and Back lands at the top (CON-289).
 */
async function settled() {
  const fade = (document as Document & { activeViewTransition?: { finished: Promise<unknown> } | null }).activeViewTransition;
  await fade?.finished.catch(() => {});
  await hydrated(TARGETS);
  for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done));
}

/** what the layer styles or moves (desktop/parallax.ts, magnetic.ts, scenes.ts): React must have it first */
const TARGETS = "[data-parallax], [data-parallax] img, [data-magnetic], [data-scene]";

/**
 * The desktop "wow" layer: only with a mouse, a wide screen and motion allowed,
 * fetched with import() once the browser is idle, so it never ships in the first load.
 * It restarts on every route change, and follows the media queries live: it stops when
 * they stop matching (window narrowed, reduced motion turned on) and starts again when they match.
 */
export function MotionLoader() {
  const path = usePathname();
  useEffect(() => {
    const wide = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1025px)");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    let timer: number | undefined;
    let idleId: number | undefined;
    let gen = 0;
    const halt = () => {
      gen++;
      stop?.();
      stop = undefined;
      if (idleId !== undefined) { cancelIdleCallback(idleId); idleId = undefined; }
      if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
    };
    const begin = () => {
      halt();
      if (!wide.matches || calm.matches) return;
      const mine = gen;
      const go = () => Promise.all([import("./desktop"), settled()])
        .then(([m]) => { if (mine === gen) stop = m.start(); })
        .catch((e) => console.warn("motion layer did not load", e));
      if ("requestIdleCallback" in window) idleId = requestIdleCallback(go, { timeout: 2000 });
      else timer = setTimeout(go, 1200) as unknown as number;
    };
    begin();
    wide.addEventListener("change", begin);
    calm.addEventListener("change", begin);
    return () => {
      wide.removeEventListener("change", begin);
      calm.removeEventListener("change", begin);
      halt();
    };
  }, [path]);
  return null;
}
