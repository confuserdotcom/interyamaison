"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** how long a page change may take before the hairline shows: a ready page never flashes it */
const AFTER_MS = 150;

/**
 * Says a press on a link was heard while the next page is still on its way (CON-398). The page the
 * visitor is on stays until the next one is ready, then the page fade runs once; there are no
 * loading shapes in between. After 150 ms html[data-going] shows a hairline at the top
 * (app/galerie.css). It clears when the address changes, or after 10 s if the page change never
 * happens (an error, a download).
 */
export function NavPending() {
  const path = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    delete root.dataset.going;
    let show: ReturnType<typeof setTimeout> | undefined;
    let stop: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname) return;
      clearTimeout(show);
      clearTimeout(stop);
      show = setTimeout(() => { root.dataset.going = ""; }, AFTER_MS);
      stop = setTimeout(() => { delete root.dataset.going; }, 10000);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      clearTimeout(show);
      clearTimeout(stop);
      delete root.dataset.going;
    };
  }, [path]);
  return null;
}
