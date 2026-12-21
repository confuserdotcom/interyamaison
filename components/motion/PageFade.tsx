"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState, ViewTransition } from "react";

/**
 * The cross-fade between pages (`page` in app/galerie.css). It runs when the page changes, and not
 * when only the address's query does: Next applies any address change (a catalogue filter, back or
 * forward between two filters) as a React transition, and a fade there made the whole page blink
 * for a chip (CON-356).
 *
 * React reads the class from the props this boundary last rendered with, and a query change does
 * not re-render it. So it asks for the fade only while a new page is being drawn, and goes back
 * to none once that page is on screen.
 *
 * After the first page change it also marks <html data-nav>: from then on, a page's heading arrives
 * with the fade, in one move, instead of rising and drawing its line on three clocks after it
 * (app/galerie.css, CON-367). The long entrance is kept for the first page a visitor opens. It is set
 * in a layout effect, inside the commit, so the new page is captured already marked.
 */
export function PageFade({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [shown, setShown] = useState(path);
  const first = useRef(path);
  useLayoutEffect(() => {
    if (path !== first.current) document.documentElement.dataset.nav = "";
  }, [path]);
  useEffect(() => {
    // after the new page is on screen; a plain update, so it starts no transition of its own
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the reset has to follow the commit
    setShown(path);
  }, [path]);
  return <ViewTransition default={path === shown ? "none" : "page"}>{children}</ViewTransition>;
}
