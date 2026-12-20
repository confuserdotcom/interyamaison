import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { command } from "../types";

/**
 * Copies the built-in test catalogue into the database, so the team can edit it. A product already
 * there is left as it is. Rung "tap": the products go online (D1).
 */
export const importSeed = command<Record<string, never>, { products: number }>({
  name: "catalogue.import_seed",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Importer le catalogue de départ", en: "Import the starter catalogue" },
  input: z.object({}).strict() as never,
  async run(ctx) {
    const rows = SEED_PRODUCTS.map((p, i) => ({ slug: p.slug, category: p.category, position: (i + 1) * 10, active: true, featured: !!p.featured, data: p as never }));
    const { error } = await ctx.sb.from("products").upsert(rows, { onConflict: "slug", ignoreDuplicates: true });
    if (error) { console.error("importSeed", error.message); return { ok: false, failed: fr("Import impossible. Réessayez.") }; }
    ctx.refresh.tag("shop");
    ctx.refresh.path("/admin/produits");
    return { ok: true, value: { products: rows.length } };
  },
});
