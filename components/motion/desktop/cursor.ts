/**
 * A 10px ink dot that trails the (still visible) native cursor. Over [data-cursor="view"]
 * it opens into an 84px disc reading "Voir"/"View", over [data-cursor="drag"] "Glisser"/"Drag".
 * Hidden over form fields and when the pointer leaves the window.
 */
export function cursor(): () => void {
  const en = document.documentElement.lang === "en";
  const words = { view: en ? "View" : "Voir", drag: en ? "Drag" : "Glisser" } as const;

  const el = document.createElement("div");
  el.className = "mcursor";
  el.setAttribute("aria-hidden", "true");
  el.dataset.state = "hidden";
  const disc = document.createElement("span");
  disc.className = "mcursor-disc";
  const label = document.createElement("span");
  label.className = "mcursor-label";
  disc.append(label);
  el.append(disc);
  document.body.append(el);

  let x = -100, y = -100, tx = -100, ty = -100, raf = 0, first = true, outside = false;

  const frame = () => {
    x += (tx - x) * 0.2;
    y += (ty - y) * 0.2;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.1 ? requestAnimationFrame(frame) : 0;
  };

  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    tx = e.clientX; ty = e.clientY;
    if (first) { x = tx; y = ty; first = false; }
    outside = false;
    setState(e.target instanceof Element ? e.target : null);
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const setState = (t: Element | null) => {
    let state = "dot";
    if (!t || t.closest("input, textarea, select, [contenteditable]")) state = "hidden";
    else {
      const c = t.closest<HTMLElement>("[data-cursor]")?.dataset.cursor;
      if (c === "view" || c === "drag") { state = c; label.textContent = words[c]; }
    }
    if (el.dataset.state !== state) el.dataset.state = state;
  };
  const leave = () => { outside = true; el.dataset.state = "hidden"; };
  // the page can scroll under a still pointer: hit-test again, once per frame
  let sraf = 0;
  const scroll = () => {
    if (first || outside || sraf) return;
    sraf = requestAnimationFrame(() => { sraf = 0; setState(document.elementFromPoint(tx, ty)); });
  };

  addEventListener("pointermove", move, { passive: true });
  addEventListener("scroll", scroll, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);

  return () => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(sraf);
    removeEventListener("pointermove", move);
    removeEventListener("scroll", scroll);
    document.documentElement.removeEventListener("pointerleave", leave);
    el.remove();
  };
}
