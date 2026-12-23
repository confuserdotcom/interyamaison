"use client";
import { Suspense, lazy, useEffect, useState } from "react";
import type { Role } from "@/lib/auth/access";

// loads on first use only, as the palette and the help do: nothing of it is in a page's first load
const Panel = lazy(() => import("./Panel"));

const TOGGLE = "adm:assistant";

/** opens or closes the assistant from anywhere (the top bar's button) */
export function toggleAssistant() {
  window.dispatchEvent(new Event(TOGGLE));
}

/** the assistant's place in the frame (CON-335); Cmd/Ctrl+J opens and closes it, also while typing */
export function Assistant({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const toggle = () => { setUsed(true); setOpen((o) => !o); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "j" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) toggle();
    };
    window.addEventListener(TOGGLE, toggle);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(TOGGLE, toggle); window.removeEventListener("keydown", onKey); };
  }, []);
  // it stays mounted once used, so closing it or changing page keeps the conversation on screen
  return <Suspense fallback={null}>{used && <Panel open={open} role={role} onClose={() => setOpen(false)} />}</Suspense>;
}
