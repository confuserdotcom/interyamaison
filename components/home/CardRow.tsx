"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Cards in one row that scrolls sideways (CON-296): by finger, trackpad, the two buttons, or the
 * arrow keys once the row has the focus. The browser does the scrolling, so it works without scripts.
 */
export function CardRow({ label, prev, next, children }: { label: string; prev: string; next: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ start: true, end: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const read = () => setAt({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
    read();
    el.addEventListener("scroll", read, { passive: true });
    const size = new ResizeObserver(read);
    size.observe(el);
    return () => { el.removeEventListener("scroll", read); size.disconnect(); };
  }, []);
  const go = (by: 1 | -1) => {
    const el = row.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    // as many whole cards as fit, at least one
    const step = card.offsetWidth + gap;
    el.scrollBy({ left: by * step * Math.max(1, Math.floor((el.clientWidth + gap) / step)), behavior: calm() ? "auto" : "smooth" });
  };
  return (
    <div className="card-row-wrap">
      <div ref={row} className="card-row" role="region" aria-label={label} tabIndex={0} data-lenis-prevent-horizontal="">{children}</div>
      <div className="wrap card-row-nav">
        <button type="button" onClick={() => go(-1)} disabled={at.start} aria-label={prev}><ChevronLeft aria-hidden="true" strokeWidth={1.25} /></button>
        <button type="button" onClick={() => go(1)} disabled={at.end} aria-label={next}><ChevronRight aria-hidden="true" strokeWidth={1.25} /></button>
      </div>
    </div>
  );
}
