"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState, ViewTransition } from "react";

/** the catalogue or one of its categories: /fr/catalogue, /en/catalogue/miroirs */
const CATALOGUE = /^\/[a-z]{2}\/catalogue(\/|$)/;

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
 * Nor does it run between two catalogue pages (CON-425): the film at their top plays on, and a fade
 * works on pictures of the page, so it would freeze the film and dim it halfway. The title and the
 * pieces change without it, as they do for a room or a budget.
 *
 * After the first page change it also marks <html data-nav>: from then on, a page's heading arrives
 * with the fade, in one move, instead of rising and drawing its line on three clocks after it
 * (app/galerie.css, CON-367). The long entrance is kept for the first page a visitor opens. It is set
 * in a layout effect, inside the commit, so the new page is captured already marked.
 *
 * In the same layout effect a new page starts at its top (CON-398). Next scrolls to it only after
 * the fade has captured the page, so a page opened from far down the last one faded in halfway down
 * and then jumped up. Back and forward keep the browser's own place, a link marked data-keep-scroll
 * keeps the visitor's, and an address with #part is left to Next. The fade's page box does not glide between the two places: see
 * `::view-transition-group(.page)` in app/galerie.css.
 */
export function PageFade({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [shown, setShown] = useState(path);
  const prev = useRef(path);
  const popped = useRef(false);
  // where the visitor was on the old page: read from scroll events, which come after a frame, so
  // Next's own scroll inside the page change has not reached it yet
  const was = useRef(0);
  // a link that keeps the visitor's place (the catalogue's category tabs: scroll={false} plus
  // data-keep-scroll, since Next does not tell the page which one it was)
  const keep = useRef(false);
  useEffect(() => {
    const onPop = () => { popped.current = true; };
    const onClick = (e: MouseEvent) => { keep.current = !!(e.target as Element | null)?.closest?.("a[data-keep-scroll]"); };
    addEventListener("click", onClick, { capture: true });
    const onScroll = () => { was.current = scrollY; };
    onScroll();
    addEventListener("popstate", onPop);
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("popstate", onPop);
      removeEventListener("click", onClick, { capture: true });
      removeEventListener("scroll", onScroll);
    };
  }, []);
  useLayoutEffect(() => {
    if (path === prev.current) return;
    prev.current = path;
    document.documentElement.dataset.nav = "";
    const root = document.documentElement;
    root.style.setProperty("--page-was", "0px");
    if (!popped.current && !keep.current && !location.hash && was.current > 0) {
      // the old picture keeps the place it had on screen (app/galerie.css)
      root.style.setProperty("--page-was", `${-was.current}px`);
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    popped.current = false;
    keep.current = false;
  }, [path]);
  useEffect(() => {
    // after the new page is on screen; a plain update, so it starts no transition of its own
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the reset has to follow the commit
    setShown(path);
  }, [path]);
  const still = path === shown || (CATALOGUE.test(path) && CATALOGUE.test(shown) && path.slice(0, 3) === shown.slice(0, 3));
  return <ViewTransition default={still ? "none" : "page"}>{children}</ViewTransition>;
}
