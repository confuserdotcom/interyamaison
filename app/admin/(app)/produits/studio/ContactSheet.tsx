import { getProducts } from "@/lib/shop/data";
import { supabaseServer } from "@/lib/supabase/server";
import { SheetCard } from "./SheetCard";

const SHOTS = ["packshot", "angle", "macro", "room", "profile", "scale"];
const REQUIRED = new Set(["packshot", "angle", "macro", "room"]);

/**
 * The contact sheet (decision 11A): every picture the photo script put in Storage under
 * <slug>/, product by product, with the four required shots marked. A manager publishes or
 * removes each one; nothing goes live without that.
 */
export async function ContactSheet() {
  const sb = await supabaseServer();
  const products = await getProducts();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const rows = await Promise.all(products.map(async (p) => {
    const { data } = await sb.storage.from("products").list(p.slug, { limit: 100, sortBy: { column: "name", order: "asc" } });
    const files = (data ?? []).filter((f) => /\.(jpg|png|webp)$/.test(f.name));
    const pics = files.map((f) => {
      const [shot, ...fin] = f.name.replace(/\.\w+$/, "").split("-");
      const url = `${base}/storage/v1/object/public/products/${p.slug}/${f.name}`;
      return { name: f.name, shot, finish: fin.join("-") || undefined, url, live: p.images.some((i) => i.src === url) };
    }).sort((a, b) => SHOTS.indexOf(a.shot) - SHOTS.indexOf(b.shot));
    const missing = [...REQUIRED].filter((s) => !pics.some((x) => x.shot === s && !x.finish));
    return { p, pics, missing };
  }));
  const total = rows.reduce((n, r) => n + r.pics.length, 0);
  return (
    <div className="stack">
      <p className="help">
        {total
          ? `${total} photos proposées. Publiez celles qui montrent exactement la pièce (même forme, mêmes lettres, lignes droites, lumière chaude) ; retirez les autres.`
          : "Aucune photo proposée pour l’instant. Lancez node scripts/photos/generate.mjs --upload sur l’ordinateur de l’atelier."}
      </p>
      {rows.filter((r) => r.pics.length).map(({ p, pics, missing }) => (
        <section key={p.slug} className="card stack">
          <h2>{p.name} <span className="meta">{p.kind.fr}</span></h2>
          {missing.length > 0 && <p className="meta">Manquent encore : {missing.join(", ")}</p>}
          <div className="sheet-grid">
            {pics.map((x) => <SheetCard key={x.name} slug={p.slug} {...x} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
