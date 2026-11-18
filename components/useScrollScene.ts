"use client";

import { type RefObject, useEffect } from "react";
import { approach, frameDt } from "@/lib/scrollScene";

/**
 * Drives a drawing from the scroll, the way the bathroom and living-room
 * scenes do: `targets` turns the measured element's position into values
 * from 0 to 1, the shown values ease towards them (so a fast flick still
 * shows the movement), and `paint` draws them. Frames run only while
 * something moves. Under reduced motion it paints the finished state once,
 * with `still` set.
 */
export function useScrollScene(
  measure: RefObject<Element | null>,
  targets: (r: DOMRect, vw: number, vh: number) => number[],
  paint: (shown: number[], still?: boolean) => void,
  tau = 0.22,
) {
  useEffect(() => {
    const el = measure.current;
    if (!el) return;
    const n = targets(el.getBoundingClientRect(), innerWidth, innerHeight).length;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { paint(Array(n).fill(1), true); return; }
    const shown: number[] = Array(n).fill(0);
    let raf = 0, last = 0;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? frameDt(now, last) : 1 / 60;
      last = now;
      const t = targets(el.getBoundingClientRect(), innerWidth, innerHeight);
      let moving = false;
      t.forEach((v, i) => { shown[i] = approach(shown[i], v, dt, tau); if (shown[i] !== v) moving = true; });
      paint(shown);
      if (moving) raf = requestAnimationFrame(frame); else last = 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    paint(shown);
    wake();
    return () => { removeEventListener("scroll", wake); removeEventListener("resize", wake); cancelAnimationFrame(raf); };
  }, [measure, targets, paint, tau]);
}
