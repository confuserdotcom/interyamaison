import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { cursor } from "./cursor";
import { magnetic } from "./magnetic";
import { ripple } from "./ripple";
import { scenes } from "./scenes";

gsap.registerPlugin(ScrollTrigger);

/**
 * Starts the desktop layer: weighted scrolling (Lenis on the GSAP clock), the pinned
 * home scenes, the cursor, magnetic buttons and the image ripple.
 * Returns one cleanup that removes every listener, ticker, trigger and canvas.
 */
export function start(): () => void {
  const root = document.documentElement;
  root.classList.add("motion-desktop");

  // a fresh Lenis per page: it starts from the real scroll position (top after a
  // navigation, the restored spot after back/forward, the #hash target)
  const lenis = new Lenis({ lerp: 0.1, stopInertiaOnNavigate: true, allowNestedScroll: true });
  lenis.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const stops = [scenes(), cursor(), magnetic(), ripple()];
  ScrollTrigger.refresh();

  return () => {
    for (const s of stops.reverse()) s();
    gsap.ticker.remove(tick);
    gsap.ticker.lagSmoothing(500, 33);
    lenis.destroy();
    root.classList.remove("motion-desktop");
  };
}
