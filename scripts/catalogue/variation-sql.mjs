// Prints a one-time gallery update for existing products. Run only after the files are live.
// Keep custom photos and their order. Skip a new shot if the owner already supplied that view.
import "./ts.mjs";
const { ATELIER_PRODUCTS } = await import("@/lib/shop/seedAtelier");
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
const rows = ATELIER_PRODUCTS.map(({ slug, images }) =>
  "  (" + quote(slug) + ", " + quote(JSON.stringify(images.slice(5))) + "::jsonb)"
);
console.log(`begin;
with retired(slug, src) as (values
  ('miroir-organique-laiton', '/photos/organique-laiton.jpg'),
  ('miroir-rond-led', '/photos/bain-rond-led.jpg')
)
update public.products p set data = jsonb_set(p.data, '{images}', (
  select jsonb_agg(i order by n) from jsonb_array_elements(p.data->'images') with ordinality e(i,n)
  where i->>'src' is distinct from r.src
))
from retired r where p.slug = r.slug and p.data->'images' @> jsonb_build_array(jsonb_build_object('src',r.src))
and jsonb_array_length(p.data->'images') > (select count(*) from jsonb_array_elements(p.data->'images') i where i->>'src' = r.src)
returning p.slug, jsonb_array_length(p.data->'images') as pictures;

with additions(slug, images) as (values
${rows.join(",\n")}
), missing as (
  select p.slug, jsonb_agg(i order by n) as images
  from public.products p join additions a using (slug)
  cross join lateral jsonb_array_elements(a.images) with ordinality e(i,n)
  where jsonb_typeof(p.data->'images') = 'array' and not exists (
    select 1 from jsonb_array_elements(p.data->'images') old
    where old->>'src' = i->>'src' or (old->>'shot' = i->>'shot' and old->'shows' = i->'shows'))
  group by p.slug
)
update public.products p set data = jsonb_set(p.data, '{images}', (p.data->'images') || m.images)
from missing m where p.slug = m.slug
returning p.slug, jsonb_array_length(p.data->'images') as pictures;
commit;`);
