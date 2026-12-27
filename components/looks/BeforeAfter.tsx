"use client";
import { type CSSProperties, useState } from "react";
import Image from "next/image";
import { track } from "@vercel/analytics";
import { Title } from "@/components/site/Title";
import { PAIRS, type PairId } from "@/lib/looks";
import COLOURS from "@/lib/photoColours.json";
import type { Locale } from "@/lib/site";
import "./looks.css";

const T = {
  fr: { h2: "Avant. Après.", room: "Pièce", before: "Avant", after: "Après", move: "Faites glisser pour comparer", note: "Images d’ambiance : imaginez la même chose chez vous." },
  en: { h2: "Before. After.", room: "Room", before: "Before", after: "After", move: "Slide to compare", note: "Ambiance pictures: imagine the same at home." },
};

/**
 * One room bare, then dressed in wood, under one handle. The handle is a range input laid over the
 * picture, so a finger, a mouse and the arrow keys all move it. Ideas, never presented as a delivered job.
 */
export function BeforeAfter({ lang, pairs }: { lang: Locale; pairs: readonly PairId[] }) {
  const t = T[lang];
  const [id, setId] = useState<PairId>(pairs[0]);
  const [at, setAt] = useState(50);
  const p = PAIRS[id];
  const picture = (src: string, alt: string, side: "before" | "after") => (
    <Image suppressHydrationWarning key={src} src={src} alt={alt} width={1024} height={1024} sizes="(min-width:1120px) 1120px, 100vw" quality={78} data-side={side} style={{ backgroundColor: (COLOURS as Record<string, string>)[src] }} />
  );
  const before = picture(p.before, `${t.before} : ${p.alt[lang][0]}`, "before");
  const after = picture(p.after, `${t.after} : ${p.alt[lang][1]}`, "after");
  return (
    <section className="ba" aria-labelledby="ba-h">
      <div className="wrap looks-head"><Title id="ba-h" lines={[t.h2]} align="center" /></div>
      <div className="ba-stage" style={{ "--at": `${at}%` } as CSSProperties}>
        {id === "salon" ? (
          <div className="ba-salon">
            {before}
            {/* Only the empty band of walnut above the furniture is projected onto the plaster.
                Multiply keeps the fine stems in the base photo visible through the new finish. */}
            <svg width="0" height="0" aria-hidden="true">
              <clipPath id="ba-wall" clipPathUnits="objectBoundingBox">
                <path transform="scale(.001)" d="M47 102H955V782H897V686Q897 649 883 636Q867 614 808 607L816 580L765 585L772 562Q740 568 701 568L640 560L639 575H334L332 558Q277 573 201 562L213 608Q163 600 124 630Q102 644 102 687V782H47Z" />
              </clipPath>
            </svg>
            <div className="ba-reveal"><div className="ba-walnut">{after}</div></div>
          </div>
        ) : <>{after}{before}</>}
        <span className="ba-evening" aria-hidden="true" />
        <span className="ba-tag ba-tag--before" aria-hidden="true">{t.before}</span><span className="ba-tag ba-tag--after" aria-hidden="true">{t.after}</span>
        <span className="ba-line" aria-hidden="true"><i /></span>
        <input type="range" min={0} max={100} value={at} aria-label={t.move} aria-valuetext={`${t.before} ${at} %, ${t.after} ${100 - at} %`} onChange={(e) => setAt(+e.target.value)} onPointerUp={() => track("before_after", { room: id })} />
      </div>
      <div className="wrap looks-bar">
        {pairs.length > 1 && (
          <fieldset className="cp-group">
            <legend className="sr-only">{t.room}</legend>
            <div className="cp-row">
              {pairs.map((k) => (
                <label key={k} className="cp-pick cp-pick--text"><input type="radio" name="ba-room" value={k} checked={k === id} onChange={() => { setId(k); setAt(50); }} /><span>{PAIRS[k].name[lang]}</span></label>
              ))}
            </div>
          </fieldset>
        )}
        <p className="looks-note">{t.note}</p>
      </div>
    </section>
  );
}
