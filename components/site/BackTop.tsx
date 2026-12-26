"use client";
import { ArrowUp } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/site";

/** where the bottom of the screen already holds the page's own action: the 3D studio and the checkout */
const BUSY = /^\/(fr|en)\/(configurateur|commande)(\/|$)/;

/**
 * Back to the top of a long page (the home page is some fifteen screens): there once two screens
 * have gone by, above the advisor's button where a page has one.
 */
export function BackTop({ lang }: { lang: Locale }) {
  const off = BUSY.test(usePathname() ?? "");
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (off) return;
    let raf = 0;
    const look = () => { raf = 0; setOn(window.scrollY > window.innerHeight * 2); };
    const scrolled = () => { raf ||= requestAnimationFrame(look); };
    scrolled();
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => { window.removeEventListener("scroll", scrolled); cancelAnimationFrame(raf); };
  }, [off]);
  if (off) return null;
  const go = () => {
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    // the button is about to go: the keyboard starts again from the top of the page too
    document.querySelector<HTMLElement>(".site-wordmark")?.focus({ preventScroll: true });
  };
  return (
    <button type="button" className="back-top" data-on={on || undefined} inert={!on} onClick={go} aria-label={lang === "en" ? "Back to top" : "Revenir en haut"}>
      <ArrowUp aria-hidden="true" strokeWidth={1.25} />
    </button>
  );
}
