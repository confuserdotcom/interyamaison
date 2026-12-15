import { adminT } from "@/lib/admin/lang-server";
import type { Img, Product, ProposedImg } from "@/lib/shop/catalog";
import { imgShows, readPictureName, showsLabel } from "@/lib/shop/images";
import { supabaseServer } from "@/lib/supabase/server";
import { SheetCard } from "./SheetCard";

const SHOTS = ["packshot", "angle", "macro", "room", "profile", "scale"];
const REQUIRED = new Set(["packshot", "angle", "macro", "room"]);

/**
 * The contact sheet (decision 11A, ADR 0013): every proposed picture, product by product, with the
 * four required shots marked. Two kinds arrive: files the photo script put in Storage under
 * <slug>/<shot>[-<finish>].jpg, and pictures of a render batch, listed in the product's `proposed`
 * with what they show. A manager publishes or removes each one; nothing goes live without that.
 * Read from the database, not the shop's cache, so an import shows at once, inactive products too.
 */
export async function ContactSheet() {
  const t = await adminT();
  const sb = await supabaseServer();
  const { data: rowsDb } = await sb.from("products").select("slug, data").order("position");
  const products = (rowsDb ?? []).map((r) => ({ ...(r.data as unknown as Product), slug: r.slug }));
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const rows = await Promise.all(products.map(async (p) => {
    const { data } = await sb.storage.from("products").list(p.slug, { limit: 200, sortBy: { column: "name", order: "asc" } });
    const known = new Map<string, Img | ProposedImg>([...p.images, ...(p.proposed ?? [])].map((x) => [x.src, x]));
    const pics = (data ?? []).flatMap((f) => {
      const n = readPictureName(f.name);
      // hand uploads (photo-<hash>) are managed in the product form, not here
      if (!n || !SHOTS.includes(n.shot)) return [];
      const url = `${base}/storage/v1/object/public/products/${p.slug}/${f.name}`;
      const rec = known.get(url);
      // a batch picture nobody lists any more (removed by hand from the product): nothing to approve it with
      if (n.hash && !rec) return [];
      const shows = rec ? imgShows(rec) : n.finish ? { finish: n.finish } : {};
      const label = [showsLabel(p, shows, "fr"), rec?.source].filter(Boolean).join(" · ");
      return [{ name: f.name, shot: n.shot, label: label || undefined, plain: !Object.keys(shows).length, url, live: p.images.some((i) => i.src === url) }];
    }).sort((a, b) => SHOTS.indexOf(a.shot) - SHOTS.indexOf(b.shot));
    const missing = [...REQUIRED].filter((s) => !pics.some((x) => x.shot === s && x.plain));
    return { p, pics, missing };
  }));
  const total = rows.reduce((n, r) => n + r.pics.length, 0);
  return (
    <div className="stack">
      <p className="help">
        {total
          ? t.n(total, "{n} photo proposée. Publiez celles qui montrent exactement la pièce (même forme, mêmes lettres, lignes droites, lumière chaude) et exactement les choix indiqués ; retirez les autres.", "{n} photos proposées. Publiez celles qui montrent exactement la pièce (même forme, mêmes lettres, lignes droites, lumière chaude) et exactement les choix indiqués ; retirez les autres.")
          : t("Aucune photo proposée pour l’instant. Lancez node scripts/photos/generate.mjs --upload, ou importez un lot de rendus avec node scripts/catalogue/import-batch.mjs, sur l’ordinateur de l’atelier.")}
      </p>
      {rows.filter((r) => r.pics.length).map(({ p, pics, missing }) => (
        <section key={p.slug} className="card stack">
          <h2>{p.name} <span className="meta">{p.kind[t.lang]}</span></h2>
          {missing.length > 0 && <p className="meta">{t("Manquent encore : {shots}", { shots: missing.join(", ") })}</p>
}
          <div className="sheet-grid">
            {pics.map((x) => <SheetCard key={x.name} slug={p.slug} url={x.url} shot={x.shot} label={x.label} live={x.live} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
