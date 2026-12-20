"use client";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { Children, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";

const MOTION = "(prefers-reduced-motion: reduce)";
const calm = () => window.matchMedia(MOTION).matches;
const onMotion = (done: () => void) => {
  const q = window.matchMedia(MOTION);
  q.addEventListener("change", done);
  return () => q.removeEventListener("change", done);
};
/** how fast an endless row glides on its own: slow enough to read a card as it passes */
const SPEED = 28; // px per second
/** after a visitor scrolls, swipes or clicks, the row waits this long before gliding again */
const REST = 4000;

/**
 * Cards in one row that scrolls sideways (CON-296): by finger, trackpad, the two buttons, or the
 * arrow keys once the row has the focus. The browser does the scrolling, so it works without scripts.
 *
 * `endless`: the row also glides on its own and loops, like a slow marquee. It is still a real
 * scrolling row, so swiping and the buttons keep working; it waits while the pointer is over it, a
 * finger or the keyboard is on it, it is off screen, or the visitor pressed pause (WCAG 2.2.2). With
 * reduced motion it never moves by itself. The second copy of the cards, there only for the loop, is
 * hidden from screen readers and the keyboard.
 */
export function CardRow({ label, prev, next, pause, play, endless = false, children }: {
  label: string; prev: string; next: string; pause?: string; play?: string; endless?: boolean; children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ start: true, end: false });
  // the loop needs scripts: the server renders the plain row, the browser adds the copy, unless the
  // visitor asked for less motion (followed live if they change it)
  const moves = useSyncExternalStore(onMotion, () => !calm(), () => false);
  const loop = endless && moves;
  const [stopped, setStopped] = useState(false);
  const busy = useRef({ hover: false, focus: false, until: 0, seen: false });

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

  // one copy's width, gap included: scrolling that far shows exactly what the start showed
  const half = () => {
    const el = row.current, copy = el?.querySelector<HTMLElement>("[data-loop-copy]");
    return el && copy ? copy.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft : 0;
  };

  useEffect(() => {
    const el = row.current;
    if (!el || !loop) return;
    const b = busy.current;
    let raf = 0, last = 0, x = el.scrollLeft;
    const wrap = () => {
      const h = half();
      if (h <= 0) return;
      if (el.scrollLeft >= h) el.scrollLeft -= h;
    };
    const tick = (t: number) => {
      const dt = last ? Math.min(t - last, 100) : 0;
      last = t;
      const still = stopped || b.hover || b.focus || !b.seen || document.hidden || t < b.until;
      if (still) x = el.scrollLeft;
      else {
        x += (SPEED * dt) / 1000;
        el.scrollLeft = x;
      }
      wrap();
      if (Math.abs(el.scrollLeft - x) > 2) x = el.scrollLeft;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const rest = () => { b.until = performance.now() + REST; };
    const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") b.hover = true; };
    const leave = () => { b.hover = false; };
    const fin = () => { b.focus = true; };
    const fout = (e: FocusEvent) => { if (!el.contains(e.relatedTarget as Node)) b.focus = false; };
    const seen = new IntersectionObserver(([e]) => { b.seen = e.isIntersecting; });
    seen.observe(el);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", rest);
    el.addEventListener("wheel", rest, { passive: true });
    el.addEventListener("touchstart", rest, { passive: true });
    el.addEventListener("keydown", rest);
    el.addEventListener("focusin", fin);
    el.addEventListener("focusout", fout);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", rest);
      el.removeEventListener("wheel", rest);
      el.removeEventListener("touchstart", rest);
      el.removeEventListener("keydown", rest);
      el.removeEventListener("focusin", fin);
      el.removeEventListener("focusout", fout);
    };
  }, [loop, stopped]);

  const go = (by: 1 | -1) => {
    const el = row.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    busy.current.until = performance.now() + REST;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    // as many whole cards as fit, at least one
    const step = card.offsetWidth + gap;
    const by_ = by * step * Math.max(1, Math.floor((el.clientWidth + gap) / step));
    // going back from the very start of a loop: jump to the same place in the copy first
    if (loop && by < 0 && el.scrollLeft + by_ < 0) el.scrollLeft += half();
    el.scrollBy({ left: by_, behavior: calm() ? "auto" : "smooth" });
  };

  const cards = Children.toArray(children);
  return (
    <div className="card-row-wrap">
      <div ref={row} className="card-row" role="region" aria-label={label} tabIndex={0} data-lenis-prevent-horizontal="" data-loop={loop ? "" : undefined}>
        {cards}
        {loop && cards.map((c, i) => (
          <div key={`copy-${i}`} className="card-row-copy" aria-hidden="true" inert data-loop-copy={i === 0 ? "" : undefined}>{c}</div>
        ))}
      </div>
      <div className="wrap card-row-nav">
        {loop && pause && play && (
          <button type="button" className="card-row-pause" onClick={() => setStopped((s) => !s)} aria-pressed={stopped} aria-label={stopped ? play : pause} data-row-pause>
            {stopped ? <Play aria-hidden="true" strokeWidth={1.25} /> : <Pause aria-hidden="true" strokeWidth={1.25} />}
          </button>
        )}
        <button type="button" onClick={() => go(-1)} disabled={!loop && at.start} aria-label={prev}><ChevronLeft aria-hidden="true" strokeWidth={1.25} /></button>
        <button type="button" onClick={() => go(1)} disabled={!loop && at.end} aria-label={next}><ChevronRight aria-hidden="true" strokeWidth={1.25} /></button>
      </div>
    </div>
  );
}
