import type { Product } from "@/lib/shop/catalog";
import { mad } from "@/lib/shop/money";
import { packOf } from "@/lib/shop/packs";
import type { Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";

const T = {
  fr: { h: "Ce que comprend l’ensemble", parts: { wall: "Bardage, pose comprise", light: "LED du mur", niche: "Niche", nicheLed: "LED de niche", glass: "Vitre", drawer: "Tiroir", mirror: "Miroir avec LED", set: "" }, apart: "Achetés séparément", set: "En ensemble", save: "Vous gagnez" },
  en: { h: "What the set includes", parts: { wall: "Cladding, fitting included", light: "Wall LED", niche: "Niche", nicheLed: "Niche LED", glass: "Glass", drawer: "Drawer", mirror: "Mirror with LED", set: "" }, apart: "Bought one by one", set: "As a set", save: "You save" },
};

/**
 * What is in a set and what its pieces cost one by one, for the size the page opens on (CON-167). Shown only
 * when the set really costs less: the owner can change its price in the admin.
 */
export function SetParts({ p, rates, lang }: { p: Product; rates: Rates; lang: Locale }) {
  const t = T[lang], v = p.variants[0], pack = packOf(p, v.id, rates);
  if (!pack || !v.price) return null;
  const save = pack.apart - v.price;
  return (
    <section className="set-parts" aria-labelledby="set-parts-h">
      <h2 id="set-parts-h">{t.h} <span>({v.label[lang]})</span></h2>
      <dl>
        {pack.lines.map((l) => <div key={l.id}><dt>{t.parts[l.id]}{l.qty > 1 && ` × ${l.qty}`}</dt><dd>{mad(l.amount, lang)}</dd></div>)}
        {save > 0 && <><div><dt>{t.apart}</dt><dd><s>{mad(pack.apart, lang)}</s></dd></div><div className="set-parts-total"><dt>{t.set}</dt><dd>{mad(v.price, lang)}</dd></div><div><dt>{t.save}</dt><dd>{mad(save, lang)}</dd></div></>}
      </dl>
    </section>
  );
}
