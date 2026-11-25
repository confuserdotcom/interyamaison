import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { cursor } from "./cursor";
import { magnetic } from "./magnetic";
import { parallax } from "./parallax";
import { ripple } from "./ripple";
import { scenes } from "./scenes";

gsap.registerPlugin(ScrollTrigger);

/**
 * Starts the desktop layer: weighted scrolling (Lenis on the GSAP clock), the pinned
 * home scenes, the cursor, magnetic buttons and the image ripple.
 * Returns one cleanup that removes every listener, ticker, trigger and canvas.
 * The cleanup is built stage by stage: if a stage throws, what already started is torn down.
 */
export function start(): () => void {
  const stops: (() => void)[] = [];
  const stop = () => {
    for (const s of stops.splice(0).reverse()) {
      try { s(); } catch { /* keep tearing down the rest */ }
    }
  };
  try {
    const root = document.documentElement;
    root.classList.add("motion-desktop");
    stops.push(() => root.classList.remove("motion-desktop"));

    // a fresh Lenis per page: it starts from the real scroll position (top after a
    // navigation, the restored spot after back/forward, the #hash target)
    const lenis = new Lenis({ lerp: 0.1, stopInertiaOnNavigate: true, allowNestedScroll: true });
    stops.push(() => lenis.destroy());
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    stops.push(() => { gsap.ticker.remove(tick); gsap.ticker.lagSmoothing(500, 33); });

    stops.push(scenes());
    stops.push(parallax());
    stops.push(cursor());
    stops.push(magnetic());
    stops.push(ripple());
    ScrollTrigger.refresh();
  } catch (e) {
    stop();
    console.warn("motion layer did not start", e);
    return () => {};
  }
  return stop;
}
