"use client";
import Link from "@/components/site/Link";
import { DRESS_EVENT, type MirrorShape, dressUrl } from "@/lib/boiserie";
import type { Locale } from "@/lib/site";
import "./dress.css";

const T = {
  fr: { h: "Et le mur autour ?", p: "Tasseaux, console, lumière : votre miroir devient une entrée.", go: "Voir mon miroir dans une entrée" },
  en: { h: "And the wall around it?", p: "Slats, a console, light: your mirror becomes an entrance.", go: "See my mirror in an entrance" },
};

/** Offered to someone who chose a mirror: the same mirror in a wood entrance. A suggestion beside the order, never a step in it. */
export function DressIt({ lang, shape, here = false }: { lang: Locale; shape: MirrorShape; here?: boolean }) {
  const t = T[lang];
  return (
    <aside className="dress" data-dress={shape}>
      <span className="dress-pic" data-shape={shape} aria-hidden="true"><i /></span>
      <div>
        <p className="dress-h">{t.h}</p>
        <p className="dress-p">{t.p}</p>
        <Link className="link link--tap" href={dressUrl(lang, shape)} onClick={here ? (e) => {
          e.preventDefault();
          dispatchEvent(new CustomEvent(DRESS_EVENT, { detail: shape }));
          document.getElementById("entree")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        } : undefined}>{t.go}</Link>
      </div>
    </aside>
  );
}
