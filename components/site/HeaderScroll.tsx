"use client";
import { useEffect } from "react";
import { onScrollFrame } from "@/lib/onScrollFrame";

export const HEADER_HIDE_AT = 120;

/** Sets data-scrolled and data-hidden on the site header. Touches the page only when one of them changes. */
export function HeaderScroll() {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>("[data-site-header]");
    if (!el) return;
    let last = window.scrollY;
    const run = (y: number) => {
      const scrolled = y > 16;
      if (scrolled !== el.hasAttribute("data-scrolled")) el.toggleAttribute("data-scrolled", scrolled);
      if (y > last && y - last > 8 && y > HEADER_HIDE_AT) {
        if (!el.hasAttribute("data-menu-open")) el.setAttribute("data-hidden", "");
        last = y;
      } else if (y < last) {
        el.removeAttribute("data-hidden");
        last = y;
      }
    };
    const onFocus = () => el.removeAttribute("data-hidden");
    el.addEventListener("focusin", onFocus);
    run(last);
    const off = onScrollFrame((y) => () => run(y));
    return () => { off(); el.removeEventListener("focusin", onFocus); };
  }, []);
  return null;
}
