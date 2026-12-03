import { Package, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { requireCan } from "@/lib/auth/session";
import { CATEGORIES, type Product, minPrice } from "@/lib/shop/catalog";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { importSeed, toggleProduct } from "./actions";
import { ShopNav } from "../boutique/ShopNav";

export const metadata = { title: "Produits" };

export default async function Products() {
  await requireCan("sales.read");
  const sb = await supabaseServer();
  const { data: rows } = await sb.from("products").select("id, slug, category, active, featured, data, position").order("category").order("position");
  return (
    <>
      <header className="page-head">
        <div><h1>Produits</h1><p className="meta">Le catalogue du site : prix, tailles, finitions, photos.</p></div>
        <div className="row">
          <Link className="btn btn-quiet" href="/admin/produits/studio"><Sparkles aria-hidden="true" strokeWidth={1.75} /> Studio photo</Link>
          <Link className="btn" href="/admin/produits/nouveau"><Plus aria-hidden="true" strokeWidth={1.75} /> Nouveau produit</Link>
        </div>
      </header>
      <ShopNav here="/admin/produits" />
      {!rows?.length ? (
        <section className="card stack">
          <p className="empty"><Package aria-hidden="true" strokeWidth={1.75} /><span>Le site montre pour l’instant le catalogue de test (prix et produits d’exemple).</span></p>
          <form action={importSeed}><button className="btn">Importer le catalogue de test pour le modifier</button></form>
          <p className="help">Ensuite, remplacez les prix, photos et textes par les vrais, ou désactivez les produits qui n’existent pas.</p>
        </section>
      ) : (
        CATEGORIES.map((c) => {
          const list = rows.filter((r) => r.category === c.id);
          if (!list.length) return null;
          return (
            <section key={c.id} className="section stack">
              <h2>{c.name.fr}</h2>
              <ul className="list">
                {list.map((r) => {
                  const p = r.data as unknown as Product;
                  return (
                    <li key={r.id}>
                      <div className="list-main">
                        <span className="who">
                          <strong><Link className="link" href={`/admin/produits/${r.slug}`}>{p.name}</Link> — {p.kind.fr}</strong>
                          <span className="meta">{p.variants.length} taille(s) · dès {mad(minPrice(p))}</span>
                        </span>
                        <span className="list-actions">
                          {r.featured && <span className="pill pill-brass">En avant</span>}
                          <form action={toggleProduct}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="active" value={r.active ? "0" : "1"} />
                            <button className={`btn btn-small ${r.active ? "btn-quiet" : ""}`}>{r.active ? "Masquer" : "Remettre en ligne"}</button>
                          </form>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
