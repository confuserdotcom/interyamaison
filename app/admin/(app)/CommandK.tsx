"use client";
import { Suspense, lazy, useEffect, useState } from "react";
import type { Role } from "@/lib/auth/access";

// the palette's code loads on first use only (D7): nothing of it is in a page's first load
const Palette = lazy(() => import("./Palette"));

const OPEN = "adm:palette";

/** opens the palette from anywhere (the search field in the top bar, the phone's search icon) */
export function openPalette() {
  window.dispatchEvent(new Event(OPEN));
}

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** the page's own search box, when it shows one (a list); never the palette's */
const pageSearch = () =>
  [...document.querySelectorAll<HTMLInputElement>('input[type="search"]:not([data-palette-input])')].find((i) => i.offsetParent) ?? null;

/** Cmd/Ctrl+K anywhere, or "/" outside a field (on a page with no search box of its own), opens the command palette */
export function CommandK({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const show = () => { setUsed(true); setOpen(true); };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const slash = k === "/" && !typing(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey;
      // "/" on a list with its own search box goes there first (CON-93); elsewhere, the palette
      const box = slash ? pageSearch() : null;
      if (box) {
        e.preventDefault();
        box.focus();
        box.select();
        return;
      }
      if ((k === "k" && (e.metaKey || e.ctrlKey)) || slash) {
        e.preventDefault();
        setUsed(true);
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN, show);
    };
  }, []);
  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <Palette open={open} role={role} onClose={() => setOpen(false)} />
    </Suspense>
  );
}
