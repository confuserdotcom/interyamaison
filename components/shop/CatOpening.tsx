"use client";
import Link from "@/components/site/Link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Pic } from "@/components/site/Pic";
import { slowNetwork } from "@/lib/roomSet";
import { FILM, FILM_TALL, type Opening, openingFrom } from "@/lib/shop/opening";
import type { Locale } from "@/lib/site";

export type WallTile = { slug: string; name: string; href: string; src: string; w: number; h: number; bg?: string };

const noop = () => () => {};
// the opening asked for in the address; null on the server and for today's banner
const useOpening = () => useSyncExternalStore<Opening | null>(noop, () => openingFrom(location.search), () => null);

/**
 * The catalogue's opening while the owner picks one (CON-369): drawn over the banner's place, under
 * its scrim and title. The pre-paint script (lib/shop/opening.ts) already hid the banner photo.
 */
export function CatOpening({ tiles, lang }: { tiles: WallTile[]; lang: Locale }) {
  const opening = useOpening();
  if (opening === "wall") return <Wall tiles={tiles} lang={lang} />;
  if (opening === "film") return <Film />;
  return null;
}

/**
 * Real product photos in rows that drift slowly sideways (transforms only), each a link to its piece.
 * The drift waits while a pointer, a finger or the keyboard is on the wall, and never runs under
 * reduced motion (CSS). The second copy of each row only closes the loop: hidden from screen
 * readers and the keyboard.
 */
function Wall({ tiles, lang }: { tiles: WallTile[]; lang: Locale }) {
  const rows = [0, 1, 2].map((r) => tiles.filter((_, i) => i % 3 === r));
  return (
    <div className="cat-wall" data-wall aria-label={lang === "fr" ? "Quelques pièces du catalogue" : "Some pieces from the catalogue"} role="group">
      {rows.map((row, r) => (
        <div key={r} className="cat-wall-row" data-row={r}>
          {[0, 1].map((copy) => (
            <div key={copy} className="cat-wall-track" aria-hidden={copy ? "true" : undefined} inert={copy ? true : undefined}>
              {row.map((t, i) => (
                <Link key={`${t.slug}-${i}`} href={t.href} className="cat-wall-tile" aria-label={t.name} data-wall-tile={copy ? undefined : t.slug}>
                  <Pic src={t.src} alt="" w={t.w} h={t.h} sizes="(min-width:761px) 18vw, 38vw" bg={t.bg} />
                </Link>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * The mirror-cylinder film (CON-368). The poster is a complete opening on its own and the page's main
 * picture (preloaded before the first paint). The video is asked for only after the page has loaded,
 * on screen, and never under reduced motion, Save-Data or a slow connection. It pauses off screen and
 * when the tab is hidden; a refused play() (power saving, Low Power Mode) leaves the poster.
 */
function Film() {
  const ref = useRef<HTMLVideoElement>(null);
  const tall = useSyncExternalStore(noop, () => matchMedia(FILM_TALL).matches, () => false);
  const f = tall ? FILM.tall : FILM.wide;
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || slowNetwork(net)) return;
    let seen = false, started = false;
    const play = () => { if (seen && !document.hidden) v.play().catch(() => { /* power saving refused it: the poster stays */ }); };
    const start = () => {
      if (started) return;
      started = true;
      v.src = f.video;
      play();
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (!seen) { v.pause(); return; }
      // after the page has loaded, so the film never competes with the catalogue's photos
      if (document.readyState === "complete") start(); else addEventListener("load", start, { once: true });
      if (started) play();
    });
    io.observe(v);
    const onHide = () => (document.hidden ? v.pause() : play());
    document.addEventListener("visibilitychange", onHide);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", onHide); removeEventListener("load", start); };
  }, [f.video]);
  return (
    <video
      ref={ref} key={f.video} className="cat-film" data-film poster={f.poster} width={f.w} height={f.h}
      muted playsInline loop preload="none" aria-hidden="true" disablePictureInPicture
    />
  );
}
