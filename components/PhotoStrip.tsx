import Image from "next/image";
import type { Photo } from "@/lib/photos";
import type { Locale } from "@/lib/site";
import { Rise } from "./Rise";

/** A row of the atelier's own photographs. */
export function PhotoStrip({ h2, photos, lang, tone = "paper" }: { h2: string; photos: Photo[]; lang: Locale; tone?: "paper" | "cream" }) {
  return (
    <section className={`page-block tone-${tone}`}>
      <div className="wrap">
        <Rise text={h2} />
        <div className="photo-strip" style={{ "--n": Math.min(photos.length, 4) } as React.CSSProperties}>
          {photos.map((ph) => (
            <figure key={ph.src}>
              <Image src={ph.src} alt={ph.alt[lang]} width={ph.w} height={ph.h} sizes="(max-width: 1040px) 50vw, 25vw" />
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
