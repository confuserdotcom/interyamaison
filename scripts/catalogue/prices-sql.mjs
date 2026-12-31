// Prints the SQL that puts the owner's price list of 2026-12-30 (CON-167) in a database's catalogue: the sizes, prices,
// finishes and options of the products the list covers, then the pieces the database does not have yet. Everything else
// on a product (name, order, pictures the owner uploaded, on or off sale) stays. Written for one use: it takes the
// place of prices changed in the admin on these products, so run it once, with the owner's yes.
// It only prints; how to run it: docs/shop-setup.md.
//   node scripts/catalogue/prices-sql.mjs --before > before.sql   the same products as they are now: keep its answer
//   node scripts/catalogue/prices-sql.mjs > prices.sql
//   node scripts/catalogue/prices-sql.mjs --sets > sets.sql        later: only the pairs, trios and larger sets of mirrors
//   node scripts/catalogue/prices-sql.mjs --shapes > shapes.sql    last: the bouclé, logo and cut mirrors, and Arcade's price
import "./ts.mjs";
import { SETS } from "./mirror-sets.mjs";
import { SHAPES } from "./mirror-shapes.mjs";

const { SEED_PRODUCTS } = await import("@/lib/shop/seed");
const { ATELIER_PRODUCTS } = await import("@/lib/shop/seedAtelier");

/** what the price list moved on each product already sold */
const PRICES = {
  "miroir-organique-laiton": ["variants", "finishes", "description", "materials", "config", "images"],
  "miroir-rond-led": ["variants", "finishes", "options", "rules", "images"],
  "miroir-capsule-led": ["variants", "options"],
  "miroir-ondule-sur-pied": ["variants", "finishes", "config", "images"],
  "tasseaux-chene": ["variants", "finishes", "madeToOrder", "config"],
  "bardage-mural": ["variants", "options", "description", "config"],
  "mur-tv-niche": ["config"],
  "mur-tv-tasseaux": ["config"],
  "entree-lune": ["variants", "config"],
  "entree-demi-lune": ["variants", "config"],
  "miroir-rectangle-led": ["variants", "options"],
  "miroir-goutte-led": ["variants", "options"],
  "miroir-nuage-led": ["variants", "options"],
};
/** the first three sets, already in the catalogue, get their new pictures; nothing else on them moves */
const sets = process.argv.includes("--sets"), shapes = process.argv.includes("--shapes");
const MOVED = shapes ? { "miroir-salon-logo": ["variants", "options"] } : sets ? { "miroir-duo": ["images"], "miroir-trio": ["images"], "miroir-vagues-jumelles": ["images"] } : PRICES;
const quote = (s) => `'${s.replaceAll("'", "''")}'`;
if (process.argv.includes("--before")) {
  console.log(`select slug, version, data from public.products where slug in (${Object.keys(MOVED).map(quote).join(", ")}) order by slug;`);
  process.exit(0);
}
const moved = Object.entries(MOVED).map(([slug, keys]) => {
  const p = SEED_PRODUCTS.find((x) => x.slug === slug);
  return `  (${quote(slug)}, ${quote(JSON.stringify(Object.fromEntries(keys.map((k) => [k, p[k] ?? null]))))}::jsonb)`;
});
/** the same places as atelier-sql.mjs: the first free one of each family */
const next = { miroirs: 41, bois: 61 };
const added = ATELIER_PRODUCTS.map((p) => ({ p, at: next[p.category]++ })).filter(({ p }) => p.slug in SETS === sets && p.slug in SHAPES === shapes)
  .map(({ p, at }) => `  (${quote(p.slug)}, ${quote(p.category)}, ${at}, true, ${!!p.featured}, ${quote(JSON.stringify(p))}::jsonb)`);
// a picture the owner uploaded stays after ours, unless it shows a finish that is no longer sold
console.log(`begin;
with list(slug, patch) as (values
${moved.join(",\n")}
)
update public.products p set data = (p.data || l.patch || case when l.patch ? 'images' then jsonb_build_object('images', l.patch->'images' || coalesce((
    select jsonb_agg(i order by o) from jsonb_array_elements(coalesce(p.data->'images', '[]'::jsonb)) with ordinality e(i, o)
    where i->>'src' !~ '^/(photos|catalog)/' and coalesce(i->>'source', '') <> 'ai'
      and (coalesce(i->'shows'->>'finish', i->>'finish') is null or l.patch->'finishes' @> jsonb_build_array(jsonb_build_object('id', coalesce(i->'shows'->>'finish', i->>'finish'))))
  ), '[]'::jsonb)) else '{}'::jsonb end) - array(select key from jsonb_each(l.patch) where value = 'null'::jsonb)
from list l where p.slug = l.slug
returning p.slug, p.version, p.data->'variants'->0->>'price' as first_price;
insert into public.products (slug, category, position, active, featured, data) values
${added.join(",\n")}
on conflict (slug) do nothing
returning slug, category, position;
commit;`);
