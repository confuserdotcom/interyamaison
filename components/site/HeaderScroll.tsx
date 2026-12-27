"use client";
import { useEffect } from "react";

export const HEADER_HIDE_AT = 120;

/** Sets data-scrolled and data-hidden on the site header. Passive listener, one rAF per frame. */
export function HeaderScroll() {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>("[data-site-header]");
    if (!el) return;
    let last = window.scrollY;
    let tick = false;
    const run = () => {
      tick = false;
      const y = window.scrollY;
      if (y > 16) el.setAttribute("data-scrolled", ""); else el.removeAttribute("data-scrolled");
      if (y > last && y - last > 8 && y > HEADER_HIDE_AT) {
        if (!el.hasAttribute("data-menu-open")) el.setAttribute("data-hidden", "");
        last = y;
      } else if (y < last) {
        el.removeAttribute("data-hidden");
        last = y;
      }
    };
    const onScroll = () => {
      if (!tick) { tick = true; requestAnimationFrame(run); }
    };
    const onFocus = () => el.removeAttribute("data-hidden");
    el.addEventListener("focusin", onFocus);
    run();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); el.removeEventListener("focusin", onFocus); };
  }, []);
  return null;
}
