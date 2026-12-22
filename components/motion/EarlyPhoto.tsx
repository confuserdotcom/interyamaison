"use client";

import { useEffect } from "react";
import { preload } from "react-dom";
import { type Covers, arrivalPhoto, mainImgProps } from "@/lib/arrivalPhoto";

/** how long a mouse rests on a link before we fetch: a pass across the page fetches nothing */
const HOVER_MS = 80;

/** Save-Data, or a 2G line: the visitor pays for every byte, so nothing is fetched ahead */
function sparing(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (c.saveData === true || /(^|-)2g$/.test(c.effectiveType ?? ""));
}

/**
 * One listener for the whole site (CON-366): when a visitor reaches for a link to the catalogue, a
 * category or a product (a touch, a mouse resting 80 ms, the keyboard's focus), the page's main
 * photo starts downloading, with the srcset and sizes the page will ask for (mainImgProps), so the
 * page fade shows it instead of waiting on it. Each photo once. React's preload() puts the
 * <link rel=preload> in the head, and dedupes it with the one the page's own Pic adds on arrival.
 */
export function EarlyPhoto({ covers }: { covers: Covers }) {
  useEffect(() => {
    const done = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const fetchFor = (target: EventTarget | null) => {
      const a = (target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || a.pathname === location.pathname) return;
      const photo = arrivalPhoto(a.pathname, a.getAttribute("data-arrive"), covers);
      if (!photo || sparing()) return;
      const p = mainImgProps(photo);
      if (done.has(p.src)) return;
      done.add(p.src);
      preload(p.src, { as: "image", imageSrcSet: p.srcSet, imageSizes: p.sizes, fetchPriority: "high" });
    };

    const onDown = (e: PointerEvent) => fetchFor(e.target);
    // the link under the mouse: moving over its own photo and words does not restart the wait
    let over: Element | null = null;
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const a = (e.target as Element | null)?.closest?.("a[href]") ?? null;
      if (a === over) return;
      over = a;
      clearTimeout(timer);
      if (a) timer = setTimeout(() => fetchFor(a), HOVER_MS);
    };
    const onOut = (e: PointerEvent) => {
      if (over && !over.contains(e.relatedTarget as Node | null)) {
        over = null;
        clearTimeout(timer);
      }
    };
    const onFocus = (e: FocusEvent) => fetchFor(e.target);

    const opts = { capture: true, passive: true };
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("pointerover", onOver, opts);
    document.addEventListener("pointerout", onOut, opts);
    document.addEventListener("focusin", onFocus, opts);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", onDown, opts);
      document.removeEventListener("pointerover", onOver, opts);
      document.removeEventListener("pointerout", onOut, opts);
      document.removeEventListener("focusin", onFocus, opts);
    };
  }, [covers]);
  return null;
}
