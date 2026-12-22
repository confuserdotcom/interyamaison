"use client";
import Link from "@/components/site/Link";
import { useSyncExternalStore } from "react";
import { Pic } from "@/components/site/Pic";
import { openingFrom } from "@/lib/shop/opening";
import type { Locale } from "@/lib/site";

export type WallTile = { slug: string; name: string; href: string; src: string; w: number; h: number; bg?: string };

const noop = () => () => {};
/**
 * The wall of product photos, behind `?opening=wall` while the owner decides on it (CON-369): drawn
 * over the film's place, under its scrim and title. The pre-paint script (lib/shop/opening.ts)
 * already hid the film's first frame.
 */
export function CatOpening({ tiles, lang }: { tiles: WallTile[]; lang: Locale }) {
  const wall = useSyncExternalStore(noop, () => openingFrom(location.search) === "wall", () => false);
  return wall ? <Wall tiles={tiles} lang={lang} /> : null;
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
