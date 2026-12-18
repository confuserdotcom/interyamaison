import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps someone from losing what they typed: the browser asks on a reload or a closed tab, and a
 * link to another admin page waits in `leave` until the page has asked. `release` lets the next
 * move through (the work was saved, or the person said to leave).
 */
export function useUnsaved(dirty: boolean) {
  const [leave, setLeave] = useState<string | null>(null);
  const free = useRef(false);
  const release = useCallback(() => { free.current = true; }, []);
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => { if (!free.current) e.preventDefault(); };
    const click = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || free.current || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank" || a.origin !== location.origin || a.getAttribute("href")!.startsWith("#")) return;
      e.preventDefault();
      e.stopPropagation();
      setLeave(a.pathname + a.search + a.hash);
    };
    window.addEventListener("beforeunload", unload);
    // before the router's own handler on the link
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty]);
  return { leave, setLeave, release };
}
