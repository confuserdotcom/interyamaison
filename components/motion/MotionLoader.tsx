"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * The desktop "wow" layer: only with a mouse, a wide screen and motion allowed,
 * fetched with import() once the browser is idle, so it never ships in the first load.
 * It restarts on every route change; start() returns the cleanup.
 */
export function MotionLoader() {
  const path = usePathname();
  useEffect(() => {
    const ok = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1025px)").matches
      && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!ok) return;
    let stop: (() => void) | undefined;
    let dead = false;
    const go = () => import("./desktop")
      .then((m) => { if (!dead) stop = m.start(); })
      .catch((e) => console.warn("motion layer did not load", e));
    const idle = "requestIdleCallback" in window;
    const id = idle ? requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 1200);
    return () => {
      dead = true;
      stop?.();
      if (idle) cancelIdleCallback(id); else clearTimeout(id);
    };
  }, [path]);
  return null;
}
