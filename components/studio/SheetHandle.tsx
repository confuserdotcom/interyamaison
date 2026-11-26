"use client";

import { type PointerEvent, useRef } from "react";

export type SheetSize = "peek" | "half" | "full";
const ORDER: SheetSize[] = ["peek", "half", "full"];

/**
 * The grab bar on top of the phone's bottom sheet. A tap moves the sheet to the next
 * height (peek, half, full, then back to peek); a drag follows the finger and lets go on
 * the height in the direction it went. Hidden on wide screens, where the panel is a column.
 */
export function SheetHandle({ size, onSize, labels }: {
  size: SheetSize;
  onSize: (s: SheetSize) => void;
  labels: { more: string; less: string };
}) {
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const studio = (el: Element) => el.closest<HTMLElement>(".studio");

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    const panel = e.currentTarget.closest<HTMLElement>(".studio-panel");
    if (!panel) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, h: panel.getBoundingClientRect().height, moved: false };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 6) d.moved = true;
    if (!d.moved) return;
    const host = studio(e.currentTarget);
    if (!host) return;
    const max = host.getBoundingClientRect().height;
    // the sheet follows the finger while it is held
    host.style.setProperty("--sheet-drag", `${Math.min(max, Math.max(96, d.h - dy))}px`);
    host.setAttribute("data-dragging", "");
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    const host = studio(e.currentTarget);
    host?.style.removeProperty("--sheet-drag");
    host?.removeAttribute("data-dragging");
    if (!d) return;
    const i = ORDER.indexOf(size);
    if (!d.moved) { onSize(ORDER[(i + 1) % ORDER.length]); return; }
    const dy = e.clientY - d.y;
    if (dy < -40) onSize(ORDER[Math.min(ORDER.length - 1, i + 1)]);
    else if (dy > 40) onSize(ORDER[Math.max(0, i - 1)]);
  };

  const full = size === "full";
  return (
    <button
      type="button" className="sheet-handle" data-sheet-handle
      aria-label={full ? labels.less : labels.more} aria-expanded={size !== "peek"}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={(e) => {
        const i = ORDER.indexOf(size);
        if (e.key === "ArrowUp") { e.preventDefault(); onSize(ORDER[Math.min(2, i + 1)]); }
        if (e.key === "ArrowDown") { e.preventDefault(); onSize(ORDER[Math.max(0, i - 1)]); }
      }}
      onClick={(e) => { if (e.detail === 0) onSize(ORDER[(ORDER.indexOf(size) + 1) % ORDER.length]); }}
    >
      <span aria-hidden="true" />
    </button>
  );
}
