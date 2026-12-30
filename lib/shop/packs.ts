import type { MirrorShape, Wall } from "@/lib/boiserie/options";
import { madeOf, pieceFromQuery } from "./pieces";
import type { Product } from "./catalog";
import { DEFAULT_RATES, type Rates, type WallLine, studioQuery, wallPrice } from "./pricing";

/**
 * The sets: a clad wall sold with its mirror, its drawer and its niche (CON-167). What is in one is read
 * from the wall drawn for it, and priced by the same rules as a wall composed on the page, so the set and
 * its parts cannot drift apart. The mirror is not in the studio link (made.ts), so it is named here.
 */
const PACKS: Record<string, MirrorShape> = {
  "entree-lune": "round", "entree-demi-lune": "halfmoon", "entree-demi-lune-bois": "halfmoon", "mur-tv-complet": "none",
};

/** the wall a set is, at one of its sizes; null when the product is not a set */
export function packWall(slug: string, config: NonNullable<Product["config"]>, variant: string): Wall | null {
  const mirror = PACKS[slug];
  if (!mirror || config.type !== "wood") return null;
  const q = studioQuery({ slug, config }, variant);
  const piece = q ? pieceFromQuery("wood", new URLSearchParams(q)) : null;
  const wall = piece?.kind === "wood" ? madeOf(piece) : null;
  return wall && { ...wall, mirror, light: mirror === "none" ? wall.light : [...wall.light, "around"] };
}

export type Pack = { lines: WallLine[]; /** what the pieces cost one by one */ apart: number };
/** what is in a set at one size; null when the product is not one */
export function packOf(p: Pick<Product, "slug" | "config">, variant: string, r: Rates = DEFAULT_RATES): Pack | null {
  const wall = p.config && packWall(p.slug, p.config, variant);
  if (!wall) return null;
  const price = wallPrice(wall, r), lines = price.lines.filter((l) => l.id !== "set");
  return price.ask.length || lines.length < 2 ? null : { lines, apart: lines.reduce((n, l) => n + l.amount, 0) };
}
