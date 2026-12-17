import { LIMITS, fromQuery } from "../mirror";
import type { Product } from "./catalog";
import type { Choices } from "./choices";
import { PIECE_LIMITS, pieceFromQuery } from "./pieces";
import { type Priced, type Quote, type Rates, priceFor, studioQuery } from "./pricing";
import type { Deal } from "./promotions";

/**
 * A product at the client's own dimensions (CON-295): typed on its page, then opened in the 3D
 * studio. The studio's own rules decide what can be made, and priceFor gives the price, so the page
 * and the studio never disagree.
 */
export type OwnSizeLimits = { width: readonly [number, number]; height: readonly [number, number]; /** one measure: a round */ single: boolean; step: number };

/** what can be typed for this product; null when its size is not a width and a height (neon, wallpaper, no 3D) */
export function ownSizeLimits(p: Pick<Product, "config">): OwnSizeLimits | null {
  const c = p.config;
  if (c?.type === "mirror") return { width: LIMITS.width, height: LIMITS.height, single: new URLSearchParams(c.query).get("s") === "round", step: LIMITS.step };
  if (c?.type === "art" || c?.type === "wood") return { ...PIECE_LIMITS[c.type], single: false, step: 1 };
  return null;
}

export type OwnSize = { query: string; width: number; height: number; quote: Quote };

/** the studio link, the size the studio will really draw (mirrors go by 5 cm) and the price; null outside the limits */
export function ownSize(p: Priced, at: { width: number; height: number }, chosen: { variant: string; finish?: string; choices?: Choices; qty?: number }, r: Rates, deal?: Deal): OwnSize | null {
  const lim = ownSizeLimits(p);
  const base = lim && studioQuery(p, chosen.variant, chosen.finish, chosen.qty, chosen.choices);
  if (!lim || !base || !p.config) return null;
  const height = lim.single ? at.width : at.height;
  const inside = (n: number, [a, b]: readonly [number, number]) => Number.isFinite(n) && n >= a && n <= b;
  if (!inside(at.width, lim.width) || !inside(height, lim.height)) return null;
  const q = new URLSearchParams(base);
  q.set("w", String(at.width));
  q.set("h", String(height));
  const type = p.config.type;
  const spec = type === "mirror" ? fromQuery(q) : pieceFromQuery(type, q);
  if (!("height" in spec)) return null;
  q.set("w", String(spec.width));
  q.set("h", String(spec.height));
  return { query: q.toString(), width: spec.width, height: spec.height, quote: priceFor({ from: "studio", spec, product: p, qty: 1 }, r, deal) };
}
