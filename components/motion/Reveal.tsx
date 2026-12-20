"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { claimed, whenClaimed } from "./hydration";

/** adds .is-in to every [data-reveal] as it enters the screen; [data-enter] opens by CSS animation on load. Re-scans per route. */
export function Reveal() {
  const path = usePathname();
  useEffect(() => {
    let live = true;
    // a node React has not hydrated yet gets its class once React has it, or React reports a mismatch (CON-347)
    const show = (el: Element) => {
      if (claimed(el)) el.classList.add("is-in");
      else void whenClaimed(el).then(() => { if (live) el.classList.add("is-in"); });
    };
    const nodes = document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            io.unobserve(e.target);
            show(e.target);
          }
        }
      },
      // Chrome measures the target through its own clip-path, so a closed arch only shows its
      // bottom 12%: watch for that strip with the viewport stretched half a screen downwards,
      // which opens the arch as its top enters the screen.
      { threshold: 0, rootMargin: "0px 0px 50% 0px" },
    );
    nodes.forEach((n) => io.observe(n));
    // reveal targets that mount later (client islands, lazy sections, search-param changes)
    const watch = (n: Node) => {
      if (!(n instanceof HTMLElement)) return;
      if (n.matches("[data-reveal]:not(.is-in)")) io.observe(n);
      n.querySelectorAll("[data-reveal]:not(.is-in)").forEach((c) => io.observe(c));
    };
    const mo = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(watch)));
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { live = false; io.disconnect(); mo.disconnect(); };
  }, [path]);
  return null;
}
