"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { claimed, whenClaimed } from "./hydration";

/** a screen used with a finger: no mouse to rest on a card */
const TOUCH = "(hover: none), (pointer: coarse)";
const CARDS = ".pcard [data-light-pair], .shelf-link[data-light-pair]";

/**
 * On a computer, resting the mouse on a card shows its photo in the other light. A finger has nothing to rest, so on a
 * phone the card that passes the middle of the screen does it (CON-167): data-lit, read by the --evening rules in
 * galerie.css. It is one layer fading over the same photo, so nothing more is downloaded. Off for reduced motion.
 */
export function PassingLight() {
  const path = usePathname();
  useEffect(() => {
    if (!matchMedia(TOUCH).matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const middle = new WeakSet<Element>();
    const seen = (list: IntersectionObserverEntry[]) => {
      for (const { target, isIntersecting } of list) {
        if (isIntersecting) middle.add(target); else middle.delete(target);
        const set = () => target.toggleAttribute("data-lit", middle.has(target));
        // React must know the card before a script writes on it (CON-347)
        if (claimed(target)) set(); else void whenClaimed(target).then(set);
      }
    };
    // a thin band across the middle: one row of the catalogue at a time
    const rows = new IntersectionObserver(seen, { rootMargin: "-46% 0px -46% 0px" });
    // a row that slides sideways has several cards in that band: only the one in the centre
    const sliding = new IntersectionObserver(seen, { rootMargin: "-40% -49% -40% -49%" });
    const watch = (el: Element) => (el.closest(".shelf") ? sliding : rows).observe(el);
    document.querySelectorAll(CARDS).forEach(watch);
    // cards that arrive later: a filter, the guide's answers, the favourites
    const later = new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n instanceof Element) { if (n.matches(CARDS)) watch(n); n.querySelectorAll(CARDS).forEach(watch); }
    });
    later.observe(document.body, { childList: true, subtree: true });
    return () => { rows.disconnect(); sliding.disconnect(); later.disconnect(); };
  }, [path]);
  return null;
}
