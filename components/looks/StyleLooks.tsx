"use client";
import { useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { Title } from "@/components/site/Title";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { type Panel, wallWords } from "@/lib/boiserie";
import { styleLook } from "@/lib/looks";
import type { Locale } from "@/lib/site";
import { Fade } from "./Fade";
import { Picks } from "./Picks";
import { WallLink } from "./WallLink";
import "./looks.css";

const T = {
  fr: { h2: "Un mur, neuf styles.", many: "Un mur, plusieurs styles.", style: "Style", go: "Dessiner mon mur dans ce style", note: "Images d’ambiance.", alt: "Salon au canapé crème, mur du fond : " },
  en: { h2: "One wall, nine styles.", many: "One wall, several styles.", style: "Style", go: "Design my wall in this style", note: "Ambiance pictures.", alt: "Living room with a cream sofa, back wall: " },
};

/** One living room in every style, one fading into another; the button takes the style to the wall the visitor composes. `styles`: without those the owner hides. */
export function StyleLooks({ lang, styles }: { lang: Locale; styles: readonly Panel[] }) {
  const t = T[lang], names = wallWords(lang).panels;
  const root = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [style, setStyle] = useState<Panel>(styles[0]);
  const [soon, setSoon] = useState<Panel[]>([]);
  return (
    <section className="looks" aria-labelledby="styles-h">
      <div className="wrap looks-head"><Title id="styles-h" lines={[styles.length === 9 ? t.h2 : t.many]} align="center" /></div>
      <div ref={root} data-early="">
        <Fade salon className="looks-style" src={styleLook(style)} soon={soon.map(styleLook)} alt={t.alt + names[style].toLocaleLowerCase(lang)} size={[1024, 1024]} sizes="(min-width:1120px) 1120px, 100vw" />
        <div className="wrap looks-bar">
          <Picks name="look-style" legend={t.style} list={styles} names={names} value={style}
            onPick={(s) => { setStyle(s); track("look_style", { style: s }); }} onSoon={(s) => setSoon((l) => (l.includes(s) ? l : [...l, s]))} />
          <WallLink className="btn btn--primary" pick={{ panel: style }}>{t.go}</WallLink>
          <p className="looks-note">{t.note}</p>
        </div>
      </div>
    </section>
  );
}
