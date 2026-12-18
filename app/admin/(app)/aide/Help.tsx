"use client";
import { Suspense, lazy, useEffect, useState } from "react";
import type { Role } from "@/lib/auth/access";

// the panel, the tour and their texts load on first use only, as the palette does: nothing of them is in a page's first load
const HelpPanel = lazy(() => import("./HelpPanel"));
const Tour = lazy(() => import("./Tour"));

const OPEN = "adm:help";
const TOUR = "adm:tour";

/** opens the help panel from anywhere: on the list for this page, or on one article */
export function openHelp(id?: string) {
  window.dispatchEvent(new CustomEvent(OPEN, { detail: id ?? null }));
}

/** starts the day's tour (CON-310 step 3) */
export function openTour() {
  window.dispatchEvent(new Event(TOUR));
}

/** the help panel's and the tour's place in the frame (CON-310); the top bar's "?" button, Ctrl K and the guide open them */
export function Help({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  // a new object each time, so opening the same article again shows it again
  const [at, setAt] = useState<{ id: string | null }>({ id: null });
  const [used, setUsed] = useState(false);
  const [touring, setTouring] = useState(false);
  useEffect(() => {
    const show = (e: Event) => { setAt({ id: (e as CustomEvent<string | null>).detail }); setUsed(true); setOpen(true); };
    // the panel steps aside for the tour: both at once would hide the place the tour points at
    const tour = () => { setOpen(false); setTouring(true); };
    window.addEventListener(OPEN, show);
    window.addEventListener(TOUR, tour);
    return () => { window.removeEventListener(OPEN, show); window.removeEventListener(TOUR, tour); };
  }, []);
  return (
    <Suspense fallback={null}>
      {used && <HelpPanel open={open} at={at} role={role} onClose={() => setOpen(false)} />}
      {touring && <Tour role={role} onClose={() => setTouring(false)} />}
    </Suspense>
  );
}
