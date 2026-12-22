"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

export type MenuItem = { id: string; label: string; onPick: () => void; apart?: boolean };

/**
 * The right-click menu over the 3D view (CON-421): a few actions, each with its place in the panel
 * too. Arrows, Home and End move, Escape and Tab close it, and the focus goes back to the view. It
 * sits in the browser's top layer, so neither the panel nor the header covers it.
 */
export function StudioMenu({ x, y, title, items, onClose }: { x: number; y: number; title: string; items: MenuItem[]; onClose: (refocus: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  // shown at the pointer, turned back at the screen's edges, before the first paint
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.matches(":popover-open")) el.showPopover?.();
    const r = el.getBoundingClientRect(), edge = 8;
    el.style.left = `${Math.max(edge, x + r.width + edge > innerWidth ? x - r.width : x)}px`;
    el.style.top = `${Math.max(edge, Math.min(y, innerHeight - r.height - edge))}px`;
    el.focus({ preventScroll: true });
  }, [x, y, title]);

  useEffect(() => {
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close.current(false); };
    const gone = () => close.current(false);
    // the browser shifts the page by a few px when something in the panel finishes loading: not a reason to close
    const from = window.scrollY;
    const scrolled = () => { if (Math.abs(window.scrollY - from) > 40) gone(); };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("wheel", outside, { capture: true, passive: true });
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("resize", gone);
    window.addEventListener("blur", gone);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("wheel", outside, true);
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("resize", gone);
      window.removeEventListener("blur", gone);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); onClose(true); return; }
    const all = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? all.length - 1 : at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[(to + all.length) % all.length]?.focus();
  };

  return (
    <div ref={ref} popover="manual" role="menu" aria-label={title} tabIndex={-1} className="studio-menu" onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}>
      <p aria-hidden="true">{title}</p>
      {items.map((i) => (
        <button key={i.id} type="button" role="menuitem" tabIndex={-1} data-menu={i.id} data-apart={i.apart || undefined} onClick={() => { onClose(true); i.onPick(); }}>
          {i.label}
        </button>
      ))}
    </div>
  );
}
