"use client";
import { useRef, useState } from "react";
import { ViewTransition } from "react";
import { Pic } from "@/components/site/Pic";
import type { Img } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

/** desktop: the pictures stacked in one column; phone: a swipeable snap strip with dots */
export function Gallery({ images, lang, slug }: { images: Img[]; lang: Locale; slug: string }) {
  const [i, setI] = useState(0);
  const track = useRef<HTMLUListElement>(null);
  const sizes = "(min-width:901px) 50vw, 100vw";

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    if (k !== i && k >= 0 && k < images.length) setI(k);
  };
  const go = (k: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: k * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setI(k);
  };

  return (
    <div className="gal">
      <ul className="gal-track" ref={track} onScroll={onScroll}>
        {images.map((im, k) => {
          const pic = <Pic src={im.src} alt={im.alt[lang]} w={im.w} h={im.h} sizes={sizes} priority={k === 0} />;
          return <li key={im.src}>{k === 0 ? <ViewTransition name={`product-${slug}`} share="morph" default="none">{pic}</ViewTransition> : pic}</li>;
        })}
      </ul>
      {images.length > 1 && (
        <div className="gal-dots">
          {images.map((im, k) => (
            <button key={im.src} type="button" aria-label={`Photo ${k + 1} ${lang === "fr" ? "de" : "of"} ${images.length}`} aria-current={k === i} onClick={() => go(k)} />
          ))}
        </div>
      )}
    </div>
  );
}
