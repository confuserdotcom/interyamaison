import type { MirrorSpec } from "../mirror";
import type { PieceSpec } from "./pieces";
import { type Priced, variantSize } from "./pricing";
import type { ShopSettings, Zone } from "./settings";

/**
 * What delivery costs (CON-299). The zone's price, plus:
 * - a share of the price of each large piece (`s.large`), in every area, Oujda included: it needs two
 *   people or a crate. Wallpaper travels rolled, so it is never large;
 * - the fragile extra, once per order, where the atelier does not hang pieces itself. Large glass pays
 *   the higher of its share and this extra, never both.
 * Outside Morocco nothing is added: that delivery is quoted.
 */
export type Parcel = { unit: number; qty: number; fragile: boolean; /** longest side in cm, when it has one */ side?: number };
export type Delivery = { amount: number; /** the part that comes from large pieces, 0 when none */ large: number };

/** longest side of a catalogue size, in cm; undefined when it has none (a roll) */
export function productSide(p: Pick<Priced, "category" | "variants">, variant: string): number | undefined {
  if (p.category === "papier-peint") return undefined;
  const size = variantSize(variant);
  if (size) return Math.max(size[0], size[1] ?? 0);
  // a size named in the admin: read the centimetres off its own words, "90 × 120 cm"
  const v = p.variants.find((x) => x.id === variant);
  const m = v && /(\d+(?:[.,]\d+)?)(?:\s*[×x]\s*(\d+(?:[.,]\d+)?))?\s*cm/i.exec(`${v.label.fr} ${v.dims.fr}`);
  return m ? Math.max(...[m[1], m[2] ?? "0"].map((n) => Number(n.replace(",", ".")))) : undefined;
}

/** longest side of a studio piece, in cm */
export function studioSide(x: MirrorSpec | PieceSpec): number | undefined {
  if (!("kind" in x)) return Math.max(x.width, x.height);
  if (x.kind === "wallpaper") return undefined;
  return x.kind === "neon" ? x.width : Math.max(x.width, x.height);
}

/** the share added for one piece of this size, 0 up to the first limit */
export function largeShare(side: number | undefined, large: ShopSettings["large"]): number {
  if (!side) return 0;
  return side > large.overMore ? large.pctMore : side > large.over ? large.pct : 0;
}

/** what one large piece adds, to the nearest 10 DH */
export const largeFee = (piece: Pick<Parcel, "unit" | "side">, large: ShopSettings["large"]) => Math.round((piece.unit * largeShare(piece.side, large)) / 10) * 10;

export function deliveryFor(pieces: Parcel[], zone: Zone, s: Pick<ShopSettings, "fragileExtra" | "large">): Delivery {
  if (zone.id === "abroad") return { amount: zone.price, large: 0 };
  const fees = (of: Parcel[]) => of.reduce((n, l) => n + largeFee(l, s.large) * l.qty, 0);
  const glass = pieces.filter((l) => l.fragile);
  const packing = glass.length && !zone.hanging ? s.fragileExtra : 0;
  const glassFee = fees(glass), otherFee = fees(pieces.filter((l) => !l.fragile));
  return { amount: zone.price + otherFee + Math.max(packing, glassFee), large: otherFee + (glassFee > packing ? glassFee : 0) };
}
