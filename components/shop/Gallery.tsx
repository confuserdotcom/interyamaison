"use client";
import { useState } from "react";
import type { Img } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

/** one big picture, the others as thumbnails beside it (under it on a phone) */
export function Gallery({ images, lang }: { images: Img[]; lang: Locale }) {
  const [i, setI] = useState(0);
  const cur = images[i] ?? images[0];
  return (
    <div className="gallery">
      <div className="gallery-main">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={cur.src} src={cur.src} alt={cur.alt[lang]} width={cur.w} height={cur.h} fetchPriority={i === 0 ? "high" : undefined} />
      </div>
      {images.length > 1 && (
        <ul className="gallery-thumbs" aria-label={lang === "fr" ? "Autres vues" : "Other views"}>
          {images.map((im, k) => (
            <li key={im.src}>
              <button type="button" aria-pressed={k === i} onClick={() => setI(k)} aria-label={im.alt[lang]}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.src} alt="" width={im.w} height={im.h} loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
