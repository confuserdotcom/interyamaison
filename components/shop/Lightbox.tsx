"use client";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { galleryLighting } from "@/lib/shop/evening";
import { Pic } from "@/components/site/Pic";
import type { Img } from "@/lib/shop/catalog";
import { productWords } from "@/lib/shop/copy/product";
import type { Locale } from "@/lib/site";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Full-screen photos (decision 9A). A modal <dialog>: the browser keeps focus inside it and
 * closes it on Esc; focus goes back to the photo that opened it. Swipe on a phone (snap strip),
 * arrows and the arrow keys on a computer, pinch to zoom where the browser allows it.
 */
export function Lightbox({ images, lang, index, onClose }: { images: Img[]; lang: Locale; index: number | null; onClose: (at: number) => void }) {
  const t = productWords[lang];
  const box = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [at, setAt] = useState(0);
  // the photo an arrow is gliding to; while it glides, the strip's own position must not set the count
  const heading = useRef<number | null>(null);
  const n = images.length;

  useEffect(() => {
    const d = box.current;
    if (!d) return;
    if (index !== null && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
      setAt(index);
      heading.current = null;
      // React's autoFocus runs before showModal, so focus the close button once the dialog is up;
      // the strip is laid out by then too: jump straight to the photo that was clicked
      requestAnimationFrame(() => {
        d.querySelector<HTMLElement>(".lightbox-close")?.focus();
        track.current?.scrollTo({ left: index * (track.current?.clientWidth ?? 0), behavior: "auto" });
      });
    } else if (index === null && d.open) d.close();
  }, [index]);

  const go = (k: number) => {
    const el = track.current;
    if (!el) return;
    const next = (k + n) % n;
    setAt(next);
    heading.current = next;
    el.scrollTo({ left: next * el.clientWidth, behavior: calm() ? "auto" : "smooth" });
  };

  const onScroll = () => {
    const el = track.current;
    if (!el?.clientWidth) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    // the first steps of a glide are still nearest the photo it left: reading them put the count
    // back, and a quick second press then went to the same photo again
    if (heading.current !== null) {
      if (k === heading.current) heading.current = null;
      return;
    }
    if (k !== at && k >= 0 && k < n) setAt(k);
  };

  // a finger or the wheel takes over from a glide: the strip's position counts again
  const byHand = () => { heading.current = null; };

  return (
    <dialog
      ref={box}
      className="lightbox"
      aria-label={t.photos}
      onClose={() => {
        onClose(at);
        // back to what opened it; a click does not focus a button in Safari, so the gallery
        // focuses the photo itself when nothing was focused
        const o = opener.current;
        if (o && o !== document.body && o.isConnected) o.focus();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); go(at + 1); }
        if (e.key === "ArrowLeft") { e.preventDefault(); go(at - 1); }
      }}
      // a click on the dark backdrop (the dialog itself, not its content) closes it
      onClick={(e) => { if (e.target === e.currentTarget) box.current?.close(); }}
    >
      {index !== null && (
        <>
          <ul className="lightbox-track" ref={track} onScroll={onScroll} onPointerDown={byHand} onWheel={byHand}>
            {images.map((im, k) => (
              <li key={im.src} aria-hidden={k !== at || undefined}>
                <Pic lighting={galleryLighting(im.src)} src={im.src} alt={im.alt[lang]} w={im.w} h={im.h} sizes="100vw" />
              </li>
            ))}
          </ul>
          <p className="lightbox-count" aria-live="polite">{t.photo(at + 1, n)}</p>
          {n > 1 && (
            <>
              <button type="button" className="lightbox-btn lightbox-prev" onClick={() => go(at - 1)} aria-label={t.prev}><ChevronLeft aria-hidden="true" strokeWidth={1.25} /></button>
              <button type="button" className="lightbox-btn lightbox-next" onClick={() => go(at + 1)} aria-label={t.next}><ChevronRight aria-hidden="true" strokeWidth={1.25} /></button>
            </>
          )}
          <button type="button" className="lightbox-btn lightbox-close" onClick={() => box.current?.close()} aria-label={t.close}><X aria-hidden="true" strokeWidth={1.25} /></button>
        </>
      )}
    </dialog>
  );
}
