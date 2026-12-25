"use client";
import { type RefObject, useEffect, useState } from "react";
import { slowNetwork, tightNetwork } from "@/lib/roomSet";

type Net = EventTarget & { saveData?: boolean; effectiveType?: string };
const connection = () => (navigator as Navigator & { connection?: Net }).connection;

/** whether a quiet video may load at all here: never under reduced motion, Save-Data or a slow connection (`light`: a small one, 3G is enough) */
export function videoAllowed(light = false) {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches && !(light ? tightNetwork : slowNetwork)(connection());
}

/**
 * The site's one way to play a short muted loop (the catalogue film CON-368, the atelier clips
 * CON-390). The video is asked for only after the page has loaded, on screen, and never where
 * `videoAllowed` says no; until then the poster is the picture. It pauses off screen, when the tab
 * is hidden and while `held` (the visitor paused it); a refused play() (power saving, Low Power
 * Mode) leaves the poster. The browser's first guess of the connection is often too low, so a "no" is
 * asked again when that guess changes; a video already allowed is never taken back.
 */
export function useQuietVideo(ref: RefObject<HTMLVideoElement | null>, src: string, held = false, light = false) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (allowed) return;
    const net = connection();
    const ask = () => { if (videoAllowed(light)) setAllowed(true); };
    ask();
    net?.addEventListener?.("change", ask);
    return () => net?.removeEventListener?.("change", ask);
  }, [allowed, light]);
  useEffect(() => {
    const v = ref.current;
    if (!v || held || !allowed) return;
    let seen = false, started = v.getAttribute("src") === src;
    const play = () => { if (seen && !document.hidden) v.play().catch(() => { /* power saving refused it: the poster stays */ }); };
    const start = () => {
      if (started) return;
      started = true;
      v.src = src;
      play();
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (!seen) { v.pause(); return; }
      // after the page has loaded, so a video never competes with the page's photos
      if (document.readyState === "complete") start(); else addEventListener("load", start, { once: true });
      if (started) play();
    });
    io.observe(v);
    const onHide = () => (document.hidden ? v.pause() : play());
    document.addEventListener("visibilitychange", onHide);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", onHide); removeEventListener("load", start); v.pause(); };
  }, [ref, src, held, allowed]);
}
