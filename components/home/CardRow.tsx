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
/** the buttons under the row moved it: it rests, as after a swipe */
const ROW_MOVED = "row-moved";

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
    let raf = 0, last = 0, x = 0, h = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // While it glides, a frame only writes the new place: the place is counted here, never read back from the page.
    // While it waits (off screen, paused, a hand on it) no frame runs at all; `wake` starts it again.
    const tick = (t: number) => {
      raf = 0;
      if (stopped || b.hover || b.focus || !b.seen || document.hidden) return;
      if (t < b.until) { timer = setTimeout(wake, b.until - t); return; }
      if (last) x += (SPEED * Math.min(t - last, 100)) / 1000;
      last = t;
      if (h > 0 && x >= h) x -= h;
      el.scrollLeft = x;
      raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      clearTimeout(timer);
      if (raf) return;
      last = 0; x = el.scrollLeft; h = half();
      raf = requestAnimationFrame(tick);
    };
    // a hand, or the buttons, can go past the first copy too
    const loopRound = () => { if (!raf) { const at = half(); if (at > 0 && el.scrollLeft >= at) el.scrollLeft -= at; } };
    const rest = () => { b.until = performance.now() + REST; wake(); };
    const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") b.hover = true; };
    const leave = () => { b.hover = false; wake(); };
    const fin = () => { b.focus = true; };
    const fout = (e: FocusEvent) => { if (!el.contains(e.relatedTarget as Node)) { b.focus = false; wake(); } };
    const seen = new IntersectionObserver(([e]) => { b.seen = e.isIntersecting; wake(); });
    seen.observe(el);
    const size = new ResizeObserver(() => { h = half(); });
    size.observe(el);
    const on: [string, (e: never) => void][] = [["pointerenter", enter], ["pointerleave", leave], ["pointerdown", rest], ["wheel", rest], ["touchstart", rest], ["keydown", rest], ["focusin", fin], ["focusout", fout], ["scroll", loopRound], [ROW_MOVED, rest]];
    for (const [name, f] of on) el.addEventListener(name, f as EventListener, { passive: true });
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      seen.disconnect();
      size.disconnect();
      for (const [name, f] of on) el.removeEventListener(name, f as EventListener);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [loop, stopped]);

  const go = (by: 1 | -1) => {
    const el = row.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    el.dispatchEvent(new Event(ROW_MOVED));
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
      <div ref={row} className="card-row" role="region" aria-label={label} tabIndex={0} data-loop={loop ? "" : undefined}>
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
