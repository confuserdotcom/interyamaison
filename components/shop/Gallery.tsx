"use client";
import { useEffect, useRef, useState } from "react";
import { ViewTransition } from "react";
import { Pic } from "@/components/site/Pic";
import type { Img } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

// a photo may be tied to a finish (data may or may not say so)
type FinishImg = Img & { finish?: string };

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** desktop: the pictures stacked in one column; phone: a swipeable snap strip with dots */
export function Gallery({ images, lang, slug }: { images: Img[]; lang: Locale; slug: string }) {
  const [i, setI] = useState(0);
  const track = useRef<HTMLUListElement>(null);
  // while a programmatic scroll runs, the dots follow the target, not the frames in between
  const target = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // 7 of 12 columns on desktop
  const sizes = "(min-width:901px) 58vw, 100vw";

  const unlock = () => { target.current = null; clearTimeout(timer.current); };

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth || target.current !== null) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    if (k !== i && k >= 0 && k < images.length) setI(k);
  };

  const go = (k: number) => {
    const el = track.current;
    if (!el) return;
    target.current = k;
    setI(k);
    el.scrollTo({ left: k * el.clientWidth, behavior: calm() ? "auto" : "smooth" });
    clearTimeout(timer.current);
    timer.current = setTimeout(unlock, calm() ? 50 : 900);
  };

  // the buy box announces a finish; show its photo when there is one
  useEffect(() => {
    const onFinish = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const k = (images as FinishImg[]).findIndex((im) => im.finish === id);
      const el = track.current;
      if (k < 0 || !el) return;
      if (getComputedStyle(el).display === "flex") go(k);
      else el.children[k]?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "center" });
    };
    window.addEventListener("product:finish", onFinish);
    return () => { window.removeEventListener("product:finish", onFinish); clearTimeout(timer.current); };
    // go only reads refs and setI
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images]);

  return (
    <div className="gal">
      <ul className="gal-track" ref={track} onScroll={onScroll} onScrollEnd={unlock}>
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
