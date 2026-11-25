"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** adds .is-in to every [data-reveal] once it is 20% visible; [data-enter] opens at once. Re-scans per route. */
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
    nodes.forEach((n) => {
      if (n.hasAttribute("data-enter")) n.classList.add("is-in");
      else io.observe(n);
    });
    return () => io.disconnect();
  }, [path]);
  return null;
}
