// Reading `promotions` rows from the database into what priceFor uses (ADR 0006, CON-79).
// Kept apart from ./promotions on purpose (CON-352): that file is pure and runs in the browser on
// every product card, and zod would add about 30 KB gzip there. Only the server reads rows.

import { z } from "zod";
import { type CategoryId, categoryIds } from "./catalog";
import { type Promotion, normCode } from "./promotions";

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

/** what rowToPromotion() needs of a `promotions` row */
export const PROMO_COLUMNS = "id, name, scope, categories, products, kind, value, starts_at, ends_at, code, active";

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
