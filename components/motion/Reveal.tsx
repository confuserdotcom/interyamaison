"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** adds .is-in to every [data-reveal] once it is 20% visible; [data-enter] opens by CSS animation on load. Re-scans per route. */
export function Reveal() {
  const path = usePathname();
  useEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.2 },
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
    return () => { io.disconnect(); mo.disconnect(); };
  }, [path]);
  return null;
}
