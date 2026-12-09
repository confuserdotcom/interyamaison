// Promotions (ADR 0006, CON-79). A promotion is a row in `promotions`; these pure functions
// decide which one a line gets. Only priceFor calls them, so every screen and the checkout
// agree. No stacking: on each line the single biggest discount wins.

import { z } from "zod";
import { type CategoryId, categoryIds } from "./catalog";

export type Promotion = {
  id: string;
  name: string;
  /** everything, catalogue families, chosen products (by slug), or every made-to-measure estimate */
  scope: "all" | "categories" | "products" | "custom";
  categories: CategoryId[];
  products: string[];
  /** percent: 1 to 90; amount: dirhams off each piece */
  kind: "percent" | "amount";
  value: number;
  /** ISO times: from startsAt (included) to endsAt (excluded); no end runs until switched off */
  startsAt: string;
  endsAt: string | null;
  /** upper case; applies only when the visitor typed it */
  code: string | null;
  active: boolean;
};

/** what priceFor needs to apply promotions: the ones that exist, the moment, and the code typed */
export type Deal = { promotions: Promotion[]; now: Date; code?: string };

/** the promotion a line got, copied onto the order so later changes never alter it */
export type Applied = { id: string; name: string; code: string | null; off: number };

/** what a line is, for deciding which promotions cover it */
export type LineScope = {
  /** the catalogue family, or the family of a studio piece */
  category: CategoryId | null;
  /** the catalogue product whose price the line has, if any */
  slug: string | null;
  /** a made-to-measure estimate rather than a catalogue price */
  estimate: boolean;
};

export const normCode = (c: string | null | undefined) => (c ?? "").trim().toUpperCase() || null;

/** dirhams off one piece: a percent to the nearest whole dirham, never more than the price */
export function discountOn(unit: number, p: Pick<Promotion, "kind" | "value">): number {
  const off = p.kind === "percent" ? Math.round((unit * p.value) / 100) : Math.round(p.value);
  return Math.max(0, Math.min(unit, off));
}

const covers = (p: Promotion, l: LineScope) => {
  switch (p.scope) {
    case "all": return true;
    case "categories": return !!l.category && p.categories.includes(l.category);
    case "products": return !!l.slug && p.products.includes(l.slug);
    case "custom": return l.estimate;
  }
};

const runs = (p: Promotion, now: Date, code: string | null) => {
  const t = now.getTime();
  return p.active && Date.parse(p.startsAt) <= t && (p.endsAt === null || t < Date.parse(p.endsAt)) && (p.code === null || p.code === code);
};

const endOf = (p: Promotion) => (p.endsAt === null ? Infinity : Date.parse(p.endsAt));

/** the one promotion this line gets, or null; ties go to the one ending first, then the lower id */
export function bestPromotion(promotions: Promotion[], line: LineScope, unit: number, now: Date, code?: string): Applied | null {
  const typed = normCode(code);
  let best: { p: Promotion; off: number } | null = null;
  for (const p of promotions) {
    if (!runs(p, now, typed) || !covers(p, line)) continue;
    const off = discountOn(unit, p);
    if (off <= 0) continue;
    if (!best || off > best.off || (off === best.off && (endOf(p) < endOf(best.p) || (endOf(p) === endOf(best.p) && p.id < best.p.id)))) best = { p, off };
  }
  return best && { id: best.p.id, name: best.p.name, code: best.p.code, off: best.off };
}

const rowSchema = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.enum(["all", "categories", "products", "custom"]),
  categories: z.array(z.string()).nullish(),
  products: z.array(z.string()).nullish(),
  kind: z.enum(["percent", "amount"]),
  value: z.number().positive(),
  starts_at: z.string(),
  ends_at: z.string().nullish(),
  code: z.string().nullish(),
  active: z.boolean(),
});

/** a `promotions` row as priceFor uses it; null for a row that cannot be trusted (it is then ignored) */
export function rowToPromotion(row: unknown): Promotion | null {
  const r = rowSchema.safeParse(row);
  if (!r.success) return null;
  const d = r.data;
  if (d.kind === "percent" && d.value > 90) return null;
  return {
    id: d.id, name: d.name, scope: d.scope,
    categories: (d.categories ?? []).filter((c): c is CategoryId => (categoryIds as readonly string[]).includes(c)),
    products: d.products ?? [],
    kind: d.kind, value: d.value,
    startsAt: d.starts_at, endsAt: d.ends_at ?? null,
    code: normCode(d.code), active: d.active,
  };
}
