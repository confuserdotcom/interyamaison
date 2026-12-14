"use client";
import { useEffect, useRef, useState } from "react";
import { ViewTransition } from "react";
import { Pic } from "@/components/site/Pic";
import type { Img } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { imgShows, isIllustration } from "@/lib/shop/images";
import type { Locale } from "@/lib/site";
import { Lightbox } from "./Lightbox";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The product photos (decision 9A): one large picture with a rail of thumbnails beside it on a
 * computer, a swipe strip with dots on a phone; a click opens the full-screen lightbox. Picking a
 * finish in the buy box shows that finish's photo, or says it is still to come.
 */
export function Gallery({ images, lang, slug }: { images: Img[]; lang: Locale; slug: string }) {
  const t = shopCopy[lang].product;
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [missing, setMissing] = useState(false);
  const track = useRef<HTMLUListElement>(null);
  // while a programmatic scroll runs, the dots follow the target, not the frames in between
  const target = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const n = images.length;
  const sizes = "(min-width:901px) 52vw, 100vw";
  // AI pictures and renders are labelled as illustrations (decision 14A, ADR 0013)
  const illustrative = images.some(isIllustration);
  // a picture's finish is in shows (ADR 0013), or in the older single finish field; imgShows reads both
  const byFinish = images.some((im) => imgShows(im).finish);

  const unlock = () => { target.current = null; clearTimeout(timer.current); };

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth || target.current !== null) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    if (k !== i && k >= 0 && k < n) setI(k);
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
      const k = images.findIndex((im) => imgShows(im).finish === id);
      setMissing(byFinish && k < 0);
      go(k < 0 ? 0 : k);
    };
    window.addEventListener("product:finish", onFinish);
    return () => { window.removeEventListener("product:finish", onFinish); clearTimeout(timer.current); };
    // go only reads refs and setI
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images, byFinish]);

  return (
    <div className="gal" data-single={n < 2 || undefined}>
      {n > 1 && (
        <ul className="gal-rail" aria-label={t.photos}>
          {images.map((im, k) => (
            <li key={im.src}>
              <button type="button" aria-current={k === i} aria-label={t.photo(k + 1, n)} onClick={() => go(k)}>
                <Pic src={im.src} alt="" w={im.w} h={im.h} sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="gal-main">
        <ul className="gal-track" ref={track} onScroll={onScroll} onScrollEnd={unlock}>
          {images.map((im, k) => {
            const pic = <Pic src={im.src} alt={im.alt[lang]} w={im.w} h={im.h} sizes={sizes} priority={k === 0} />;
            return (
              <li key={im.src} aria-hidden={k !== i || undefined}>
                <button type="button" className="gal-zoom" tabIndex={k === i ? 0 : -1} onClick={() => setOpen(k)}>
                  {k === 0 ? <ViewTransition name={`product-${slug}`} share="morph" default="none">{pic}</ViewTransition> : pic}
                  <span className="sr-only">{t.zoom}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {n > 1 && (
          <div className="gal-dots">
            {images.map((im, k) => (
              <button key={im.src} type="button" aria-label={t.photo(k + 1, n)} aria-current={k === i} onClick={() => go(k)} />
            ))}
          </div>
        )}
        {missing && <p className="gal-caption" role="status">{t.noFinishPhoto}</p>}
        {illustrative && <p className="gal-caption">{t.aiLabel}</p>}
      </div>
      <Lightbox
        images={images}
        lang={lang}
        index={open}
        onClose={(at) => {
          setOpen(null);
          // show where the visitor was in the lightbox, and give focus back to that photo
          go(at);
          if (document.activeElement === document.body) track.current?.children[at]?.querySelector<HTMLElement>(".gal-zoom")?.focus({ preventScroll: true });
        }}
      />
    </div>
  );
}
