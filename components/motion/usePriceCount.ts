"use client";
import { useEffect, useRef, useState } from "react";

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

// asked once and kept: the answer stays up to date by itself, and asking anew costs a style pass
let asked: { by: typeof window.matchMedia; mq: MediaQueryList } | null = null;
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  if (asked?.by !== window.matchMedia) asked = { by: window.matchMedia, mq: window.matchMedia("(prefers-reduced-motion: reduce)") };
  return asked.mq.matches;
}

/** rAF tween from → to. Calls onUpdate each frame; returns a cancel function. Reduced motion: target at once. */
export function animateNumber(from: number, to: number, ms: number, onUpdate: (v: number) => void): () => void {
  if (prefersReducedMotion() || from === to || ms <= 0) {
    onUpdate(to);
    return () => {};
  }
  let id = 0;
  let start: number | null = null;
  const step = (now: number) => {
    start ??= now;
    const t = Math.min(1, (now - start) / ms);
    onUpdate(t >= 1 ? to : from + (to - from) * easeOutCubic(t));
    if (t < 1) id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return () => cancelAnimationFrame(id);
}

/** the number on screen glides to `value`; never animates on first render */
export function usePriceCount(value: number, ms = 400): number {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    return animateNumber(current.current, value, ms, (v) => {
      current.current = v;
      setShown(v);
    });
  }, [value, ms]);
  return Math.round(prefersReducedMotion() ? value : shown);
}
