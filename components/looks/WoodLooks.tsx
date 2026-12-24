"use client";
import { useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { Title } from "@/components/site/Title";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { WOOD_EVENT, type Wood, wallWords, woods } from "@/lib/boiserie";
import { LOOK_SIZE, wallLook } from "@/lib/looks";
import type { Locale } from "@/lib/site";
import { Fade } from "./Fade";
import { Picks } from "./Picks";
import "./looks.css";

const T = {
  fr: { h2: "Choisissez le bois.", wood: "Teinte", go: "Dessiner mon mur dans cette teinte", note: "Images d’illustration. L’atelier confirme la teinte avec vous.", ai: "illustration générée par IA",
    entree: "Entrée en tasseaux avec miroir rond et console", tv: "Mur TV en tasseaux avec meuble bas" },
  en: { h2: "Choose the wood.", wood: "Finish", go: "Design my wall in this finish", note: "Illustration pictures. The atelier confirms the finish with you.", ai: "AI-generated illustration",
    entree: "Slatted entrance with a round mirror and a console", tv: "Slatted TV wall with a low unit" },
};

/** An entrance and a TV wall side by side, recoloured together by one row of woods; the button takes the wood to the wall the visitor draws. */
export function WoodLooks({ lang }: { lang: Locale }) {
  const t = T[lang], names = wallWords(lang).woods;
  const root = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [wood, setWood] = useState<Wood>("walnut");
  const [soon, setSoon] = useState<Wood[]>([]);
  const alt = (what: string) => `${what}, ${names[wood].toLocaleLowerCase(lang)} (${t.ai})`;
  return (
    <section className="looks" id="teintes" aria-labelledby="looks-h">
      <div className="wrap looks-head"><Title id="looks-h" lines={[t.h2]} align="center" /></div>
      <div ref={root} data-early="">
        <div className="looks-walls">
          <Fade className="looks-entree" src={wallLook("entree", wood)} soon={soon.map((w) => wallLook("entree", w))} alt={alt(t.entree)} size={LOOK_SIZE.entree} sizes="(min-width:700px) 64vw, 134vw" />
          <Fade className="looks-tv" src={wallLook("tv", wood)} soon={soon.map((w) => wallLook("tv", w))} alt={alt(t.tv)} size={LOOK_SIZE.tv} sizes="(min-width:700px) 36vw, 100vw" />
        </div>
        <div className="wrap looks-bar">
          <Picks name="look-wood" legend={t.wood} list={woods} names={names} value={wood} look="wood"
            onPick={(w) => { setWood(w); track("look_wood", { wood: w }); }} onSoon={(w) => setSoon((s) => (s.includes(w) ? s : [...s, w]))} />
          <a className="btn btn--primary" href="#entree" onClick={() => dispatchEvent(new CustomEvent(WOOD_EVENT, { detail: wood }))}>{t.go}</a>
          <p className="looks-note">{t.note}</p>
        </div>
      </div>
    </section>
  );
}
