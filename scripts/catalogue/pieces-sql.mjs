// Prints the SQL that gives the products of a database the catalogue's pictures (lib/shop/fresh.ts, CON-456):
// that list, in its order, in place of what was there. Of the old list it drops the pictures shipped with the
// site (/photos, /catalog) and the old AI renders; a picture the owner uploaded stays, after the new ones. A
// product that already lists any of them is left as it is, so running it twice changes nothing and undoes no
// choice of the owner's. Files in Storage are not touched. It only prints; how to run it: docs/shop-setup.md.
//   node scripts/catalogue/pieces-sql.mjs > pieces.sql
import "./ts.mjs";

const { FRESH } = await import("@/lib/shop/fresh");
/** a finish a database sells that looks like another one: anti-fog does not show, so it takes the warm light's pictures */
const SAME = [["miroir-rond-led", "antifog", "warm"]];
const quote = (s) => `'${s.replaceAll("'", "''")}'`;
const row = (slug, finish, images) => `  (${quote(slug)}, ${finish ? quote(finish) : "null"}, ${quote(JSON.stringify(images))}::jsonb)`;
const rows = [
  ...Object.entries(FRESH).map(([slug, images]) => row(slug, null, images)),
  ...SAME.map(([slug, finish, like]) => row(slug, finish, FRESH[slug].filter((i) => i.shows?.finish === like).map((i) => ({ ...i, shows: { finish } })))),
];
console.log(`with pieces(slug, finish, images) as (values
${rows.join(",\n")}
), done as (
  update public.products p set data = jsonb_set(p.data, '{images}',
    n.images
    || coalesce((select jsonb_agg(i) from pieces x, jsonb_array_elements(x.images) i where x.slug = p.slug and p.data->'finishes' @> jsonb_build_array(jsonb_build_object('id', x.finish))), '[]'::jsonb)
    || coalesce((select jsonb_agg(i order by o) from jsonb_array_elements(coalesce(p.data->'images', '[]'::jsonb)) with ordinality e(i, o) where i->>'src' !~ '^/(photos|catalog)/' and coalesce(i->>'source', '') <> 'ai'), '[]'::jsonb))
  from pieces n
  where p.slug = n.slug and n.finish is null and not exists (
    select 1 from jsonb_array_elements(coalesce(p.data->'images', '[]'::jsonb)) i, jsonb_array_elements(n.images) j where i->>'src' = j->>'src' and j->>'src' like '/catalog/pieces/%'
  )
  returning p.slug, p.version, jsonb_array_length(p.data->'images') as pictures
)
select * from done order by slug;`);
