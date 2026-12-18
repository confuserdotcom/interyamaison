"use client";
import { Suspense, lazy, useEffect, useState } from "react";
import type { Role } from "@/lib/auth/access";

// the panel and its articles load on first use only, as the palette does: nothing of them is in a page's first load
const HelpPanel = lazy(() => import("./HelpPanel"));

const OPEN = "adm:help";

/** opens the help panel from anywhere: on the list for this page, or on one article */
export function openHelp(id?: string) {
  window.dispatchEvent(new CustomEvent(OPEN, { detail: id ?? null }));
}

/** the help panel's place in the frame (CON-310); the top bar's "?" button and Ctrl K open it */
export function Help({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  // a new object each time, so opening the same article again shows it again
  const [at, setAt] = useState<{ id: string | null }>({ id: null });
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const show = (e: Event) => { setAt({ id: (e as CustomEvent<string | null>).detail }); setUsed(true); setOpen(true); };
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);
  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <HelpPanel open={open} at={at} role={role} onClose={() => setOpen(false)} />
    </Suspense>
  );
}
