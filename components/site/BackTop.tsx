"use client";
import { Appearance } from "./Appearance";
import { HEADER_HIDE_AT } from "./HeaderScroll";
import { ArrowUp } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { lookAgain, onScrollFrame } from "@/lib/onScrollFrame";
import type { Locale } from "@/lib/site";

/** where the bottom of the screen already holds the page's own action: the 3D studio and the checkout */
const BUSY = /^\/(fr|en)\/(configurateur|commande)(\/|$)/;

/** Keep both actions in a stable spot once the header can slide away. */
export function BackTop({ lang }: { lang: Locale }) {
  const path = usePathname();
  const off = BUSY.test(path ?? "");
  const tools = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const bar = tools.current;
    if (off || !bar) return;
<<<<<<< origin/main
    let raf = 0;
    const look = () => {
      raf = 0;
      // the wall composer has its own controls all the way down the screen: the capsule would sit on its size boxes
      const work = document.querySelector(".cp")?.getBoundingClientRect(), foot = bar.offsetTop + bar.offsetHeight;
      const visible = window.scrollY > HEADER_HIDE_AT && !(work && work.top < bar.offsetTop && work.bottom > foot);
      setOn(visible);
      // Use the untransformed resting position so the capsule never reacts to its own movement.
      let lift = 0;
||||||| 8b8a5799
    let raf = 0;
    const look = () => {
      raf = 0;
      const visible = window.scrollY > HEADER_HIDE_AT;
      setOn(visible);
      // Use the untransformed resting position so the capsule never reacts to its own movement.
      let lift = 0;
=======
    // the wall composer has its own controls all the way down the screen: the capsule would sit on its size boxes.
    // Lists the browser keeps up to date by itself: asking again on every frame costs nothing while the page is the same
    const composers = document.getElementsByClassName("cp");
    const bars = ["looks-bar", "look-bar", "shelf-buy", "cp-acts", "cp-tabs", "cp-steps"].map((c) => document.getElementsByClassName(c));
    // null: not known yet, so the first look always says what it found, also on arriving from another page
    let was: boolean | null = null, lifted = 0;
    const look = (y: number) => {
      let visible = y > HEADER_HIDE_AT, lift = 0;
>>>>>>> HEAD
      if (visible) {
        // Use the untransformed resting position so the capsule never reacts to its own movement.
        const top = bar.offsetTop, bottom = top + bar.offsetHeight;
        const work = composers[0]?.getBoundingClientRect();
        visible = !(work && work.top < top && work.bottom > bottom);
        if (visible) for (const rows of bars) for (let i = 0; i < rows.length; i++) {
          const rect = rows[i].getBoundingClientRect();
          if (rect.bottom > top - 10 && rect.top < bottom + 12 && rect.top > 100) lift = Math.max(lift, Math.ceil(bottom + 12 - rect.top));
        }
      }
      if (visible === was && lift === lifted) return;
      return () => {
        if (visible !== was) setOn(was = visible);
        lifted = lift;
        bar.style.translate = lift ? `0 -${lift}px` : "";
      };
    };
    const stop = onScrollFrame(look);
    window.addEventListener("resize", lookAgain);
    return () => { stop(); window.removeEventListener("resize", lookAgain); };
  }, [off, path]);
  if (off) return null;
  const go = () => {
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    // the button is about to go: the keyboard starts again from the top of the page too
    document.querySelector<HTMLElement>(".site-wordmark")?.focus({ preventScroll: true });
  };
  return (
    <div ref={tools} className="page-tools" data-on={on || undefined} inert={!on}>
      <button type="button" className="back-top" data-on={on || undefined} onClick={go} aria-label={lang === "en" ? "Back to top" : "Revenir en haut"}>
        <ArrowUp aria-hidden="true" strokeWidth={2.1} />
        <span><span className="back-prefix">{lang === "en" ? "Back to " : "Retour en "}</span>{lang === "en" ? "top" : "haut"}</span>
      </button>
      <Appearance lang={lang} />
    </div>
  );
}
