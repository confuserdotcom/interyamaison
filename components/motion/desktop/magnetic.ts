const REACH = 40; // px around the element where the pull starts
const MAX = 6; // px of pull at most

/**
 * [data-magnetic] elements lean up to 6px toward the pointer when it comes within 40px,
 * and spring back (300 ms, CSS) when it leaves. Uses the `translate` property, so the
 * buttons' own `transform` (press shrink) keeps working.
 */
export function magnetic(): () => void {
  let raf = 0, px = 0, py = 0;
  const on = new Set<HTMLElement>();

  const frame = () => {
    raf = 0;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-magnetic]"));
    const rects = els.map((el) => el.getBoundingClientRect()); // read all, then write
    els.forEach((el, i) => {
      const r = rects[i];
      const inside = px > r.left - REACH && px < r.right + REACH && py > r.top - REACH && py < r.bottom + REACH;
      if (inside) {
        const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
        const sx = Math.max(-MAX, Math.min(MAX, dx * 0.15)), sy = Math.max(-MAX, Math.min(MAX, dy * 0.15));
        el.dataset.magOn = "";
        el.style.translate = `${sx.toFixed(2)}px ${sy.toFixed(2)}px`;
        on.add(el);
      } else if (on.has(el)) {
        release(el);
      }
    });
  };
  const release = (el: HTMLElement) => {
    delete el.dataset.magOn;
    el.style.translate = "";
    on.delete(el);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const out = () => { for (const el of [...on]) release(el); };

  addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", out);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", out);
    out();
  };
}
