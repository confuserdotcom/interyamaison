"use client";
import { Suspense, lazy, useEffect, useState } from "react";
import type { Role } from "@/lib/auth/access";

// the palette's code loads on first use only (D7): nothing of it is in a page's first load
const Palette = lazy(() => import("./Palette"));

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Cmd/Ctrl+K anywhere, or "/" outside a field, opens the command palette */
export function CommandK({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === "k" && (e.metaKey || e.ctrlKey)) || (k === "/" && !typing(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey)) {
        e.preventDefault();
        setUsed(true);
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <Palette open={open} role={role} onClose={() => setOpen(false)} />
    </Suspense>
  );
}
