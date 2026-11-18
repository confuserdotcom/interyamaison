"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * The phone menu. A plain <details> opens with Enter or a tap but never
 * closes on its own: Escape, a tap outside it, or choosing a link now close
 * it, and Escape gives focus back to the button.
 */
export function Menu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const close = () => { d.open = false; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !d.open) return;
      close();
      d.querySelector("summary")?.focus();
    };
    const onPointer = (e: PointerEvent) => { if (d.open && !d.contains(e.target as Node)) close(); };
    const onClick = (e: MouseEvent) => { if ((e.target as Element).closest(".menu-panel a")) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    d.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      d.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <details ref={ref} className="menu">
      <summary>{label}</summary>
      <div className="menu-panel">{children}</div>
    </details>
  );
}
