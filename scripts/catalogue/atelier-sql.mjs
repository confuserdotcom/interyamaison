// Prints the SQL that adds the pieces made for one wall (lib/shop/seedAtelier.ts, CON-457) to a database: TV walls,
// dividers, hallway sets, cladding and lit mirrors, all on quote. Only products the database does not have are
// added; one the owner has since changed, priced or hidden is left alone, so running it twice changes nothing.
// Mirrors go after the mirrors, wood before the slat panels. It only prints; how to run it: docs/shop-setup.md.
//   node scripts/catalogue/atelier-sql.mjs [slug ...] > atelier.sql
import "./ts.mjs";

const { ATELIER_PRODUCTS } = await import("@/lib/shop/seedAtelier");
const only = process.argv.slice(2);
/** the first free place of each family: the starter catalogue sits at 10, 20, 30... */
const next = { miroirs: 41, bois: 61 };
const quote = (s) => `'${s.replaceAll("'", "''")}'`;
const rows = ATELIER_PRODUCTS.map((p) => ({ p, at: next[p.category]++ })).filter(({ p }) => !only.length || only.includes(p.slug))
  .map(({ p, at }) => `  (${quote(p.slug)}, ${quote(p.category)}, ${at}, true, ${!!p.featured}, ${quote(JSON.stringify(p))}::jsonb)`);
console.log(`insert into public.products (slug, category, position, active, featured, data) values
${rows.join(",\n")}
on conflict (slug) do nothing
returning slug, category, position, jsonb_array_length(data->'images') as pictures;`);
