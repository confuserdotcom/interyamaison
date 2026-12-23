"use client";
import { Heart } from "lucide-react";
import { useRef, useState } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { capture } from "@/lib/analytics/send";
import { favWords } from "@/lib/shop/copy/fav";
import type { Locale } from "@/lib/site";
import { isFav, toggle, useFavs } from "./favStore";

/**
 * The heart that keeps a piece in « Mes favoris » (CON-389). A button beside the card's link, never
 * inside it (a button in a link is two controls in one for a keyboard or a screen reader). 44 px.
 * The server draws it off; it shows the saved state once the browser has read the list. The
 * product page's big one keeps one name, « Ajouter aux favoris », and is pressed when kept: a name
 * that changed with the state would be read as a different button.
 */
export function FavHeart({ slug, name, lang, big = false }: { slug: string; name: string; lang: Locale; big?: boolean }) {
  const t = favWords[lang];
  const on = useFavs().some((f) => f.slug === slug);
  const [said, setSaid] = useState("");
  const ref = useRef<HTMLButtonElement>(null);
  // before React is ready every heart is drawn empty, so an early tap means "keep it": never take out a piece already kept.
  // Named, because the catalogue draws its cards anew once it has read the address (CatalogueBody)
  useEarlyTaps(ref, () => isFav(slug));
  return (
    <>
      <button
        ref={ref} data-early={`fav-${slug}`} type="button" className={big ? "fav-heart fav-heart--big" : "fav-heart"} aria-pressed={on} aria-label={big ? undefined : on ? t.remove(name) : t.add(name)} data-fav={slug}
        onClick={() => {
          const now = toggle({ slug, name });
          setSaid(now ? t.added(name) : t.removed(name));
          capture({ name: now ? "favourite_add" : "favourite_remove", props: { slug } });
        }}
      >
        <Heart aria-hidden="true" strokeWidth={1.5} fill={on ? "currentColor" : "none"} />
        {/* the big one sits under the piece's name: its words are its name (WCAG 2.5.3), aria-pressed says if it is kept */}
        {big && <span>{t.keep}</span>}
      </button>
      <span className="sr-only" role="status">{said}</span>
    </>
  );
}
