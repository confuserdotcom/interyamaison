"use client";
import Link from "@/components/site/Link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pic } from "@/components/site/Pic";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { optimizedUrl } from "@/lib/imageSrc";
import type { Img } from "@/lib/shop/catalog";
import { productWords } from "@/lib/shop/copy/product";
import { GALLERY_SIZES } from "@/lib/arrivalPhoto";
import { PLACEHOLDER, galleryFor, galleryLabel, keepView } from "@/lib/shop/images";
import type { Configuration } from "@/lib/shop/rules";
import type { Locale } from "@/lib/site";
import { CONFIG_EVENT, type ConfigDetail, PEEK_EVENT } from "./configEvents";
import { Lightbox } from "./Lightbox";

/**
 * Pictures are keyed by their place (the shot, else the position), not their file: a new choice
 * then changes the src of the same <img>, and the browser keeps the old picture on screen until
 * the new one is ready, instead of an empty frame that fills in (CON-230).
 */
const place = (im: Img, k: number) => im.shot ?? `n${k}`;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The product photos (decision 9A): one large picture with a rail of thumbnails beside it on a
 * computer, a swipe strip with dots on a phone; a click opens the full-screen lightbox.
 * It shows only the pictures of what is chosen in the buy box (ADR 0013, galleryFor): a picture of
 * another finish or size never shows as this one. With no picture of the exact choice yet, it says so
 * and offers the 3D studio. `opening` is the configuration the buy box opens on, so the server's HTML
 * already holds the right pictures.
 */
export function Gallery({ images: all, lang, opening, studio: openingStudio }: { images: Img[]; lang: Locale; opening: Configuration; studio: string | null }) {
  const t = productWords[lang];
  const [config, setConfig] = useState<ConfigDetail>({ configuration: opening, studio: openingStudio });
  // nothing of this choice at all (any neon tube can be picked): the pictures the page opened on, and the
  // caption says none shows this exact choice and offers the 3D studio
  const { images, exact } = useMemo(() => {
    const g = galleryFor(all, config.configuration);
    if (g.images.length) return g;
    const first = galleryFor(all, opening).images;
    return { images: first.length ? first : [PLACEHOLDER], exact: false };
  }, [all, config, opening]);
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const track = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEarlyTaps(box);
  // while a programmatic scroll runs, the dots follow the target, not the frames in between
  const target = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const n = images.length;
  const sizes = GALLERY_SIZES;
  // AI pictures and renders are labelled (decision 14A, ADR 0013); AI ones say AI (CON-405)
  const label = galleryLabel(images);

  const unlock = () => { target.current = null; clearTimeout(timer.current); };
  // the kind of picture on screen, for the pre-fetch below (it runs in an event, outside render)
  const shotNow = useRef<string | undefined>(undefined);
  useEffect(() => { shotNow.current = images[i]?.shot; }, [images, i]);
  // a phone has no hover to warn of a choice: once the page is quiet, fetch the same kind of picture
  // (the shot on screen) of every other choice, so a tap swaps at once (CON-230)
  const shot = images[i]?.shot;
  useEffect(() => {
    if (!shot) return;
    const box = track.current?.getBoundingClientRect().width;
    if (!box) return;
    const run = () => {
      for (const im of all) if (im.shot === shot) new Image().src = optimizedUrl(im.src, box, window.devicePixelRatio || 1);
    };
    const idle = "requestIdleCallback" in window ? requestIdleCallback(run, { timeout: 2500 }) : setTimeout(run, 1200);
    return () => ("cancelIdleCallback" in window ? cancelIdleCallback(idle as number) : clearTimeout(idle as ReturnType<typeof setTimeout>));
  }, [all, shot]);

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

  // the buy box announces each settled choice: show its pictures, on the view the client was on
  useEffect(() => {
    const onConfig = (e: Event) => setConfig((e as CustomEvent<ConfigDetail>).detail);
    // a choice about to be made: fetch the picture it will land on (the same shot, keepView) at
    // the size the browser will ask for, so the swap is instant
    const onPeek = (e: Event) => {
      const next = galleryFor(all, (e as CustomEvent<ConfigDetail>).detail.configuration).images;
      const lead = next[Math.max(0, next.findIndex((im) => im.shot && im.shot === shotNow.current))];
      const box = track.current?.getBoundingClientRect().width;
      if (lead && box) new Image().src = optimizedUrl(lead.src, box, window.devicePixelRatio || 1);
    };
    window.addEventListener(CONFIG_EVENT, onConfig);
    window.addEventListener(PEEK_EVENT, onPeek);
    return () => { window.removeEventListener(CONFIG_EVENT, onConfig); window.removeEventListener(PEEK_EVENT, onPeek); clearTimeout(timer.current); };
  }, [all]);

  // new pictures: stay on the kind of picture the client was looking at (keepView, CON-230),
  // with no slide across pictures that left. The index moves during render, React's way to adjust
  // state when a prop changes; the jump of the strip is an effect.
  const set = images.map((im) => im.src).join("|");
  const [shown, setShown] = useState({ set, images, at: i });
  if (shown.set !== set) {
    const at = keepView(shown.images, i, images);
    setShown({ set, images, at });
    setI(at);
  }
  const landAt = shown.at;
  useEffect(() => {
    unlock();
    const el = track.current;
    el?.scrollTo({ left: landAt * el.clientWidth, behavior: "auto" });
  }, [set, landAt]);

  return (
    <div className="gal" ref={box} data-early="" data-single={n < 2 || undefined}>
      {n > 1 && (
        <ul className="gal-rail" aria-label={t.photos}>
          {images.map((im, k) => (
            <li key={place(im, k)}>
              <button type="button" aria-current={k === i} aria-label={t.photo(k + 1, n)} onClick={() => go(k)}>
                <Pic src={im.src} alt="" w={im.w} h={im.h} sizes="80px" bg={im.bg} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="gal-main">
        <ul className="gal-track" ref={track} onScroll={onScroll} onScrollEnd={unlock}>
          {images.map((im, k) => {
            const pic = <Pic src={im.src} alt={im.alt[lang]} w={im.w} h={im.h} sizes={sizes} priority={k === 0} bg={im.bg} />;
            return (
              <li key={place(im, k)} aria-hidden={k !== i || undefined}>
                <button type="button" className="gal-zoom" tabIndex={k === i ? 0 : -1} onClick={() => setOpen(k)}>
                  {pic}
                  <span className="sr-only">{t.zoom}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {n > 1 && (
          <div className="gal-dots">
            {images.map((im, k) => (
              <button key={place(im, k)} type="button" aria-label={t.photo(k + 1, n)} aria-current={k === i} onClick={() => go(k)} />
            ))}
          </div>
        )}
        <p className="gal-caption" role="status" hidden={exact || undefined}>
          {!exact && <>{t.noExactPhoto}{config.studio && <> <Link className="link" href={`/${lang}/configurateur?${config.studio}`}>{t.view3d}</Link></>}</>}
        </p>
        {label && <p className="gal-caption" data-label={label}>{{ ai: t.aiLabel, ambiance: t.ambianceLabel, illustration: t.renderLabel }[label]}</p>}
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
