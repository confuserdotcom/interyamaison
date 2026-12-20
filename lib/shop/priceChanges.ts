import type { Product, T } from "./catalog";
import { type Priced, priceFor, priced } from "./pricing";
import { allConfigurations, openingConfiguration, ruleErrors } from "./rules";

/**
 * What saving a product would do to its prices (CON-170): a size's price as the product page opens on
 * it, and each supplement. null before is new, null after is taken off sale. Every size price comes
 * from priceFor; a supplement is shown as it is stored, never added up here (ARCHITECTURE.md §6).
 * Promotions are left out: this is the price the atelier decides.
 */
export type PriceChange = { what: "size" | "extra"; id: string; label: T; before: number | null; after: number | null };

type Extra = { label: T; delta: number };
function extras(p: Product): Map<string, Extra> {
  const m = new Map<string, Extra>();
  for (const f of p.finishes ?? []) m.set(`finish/${f.id}`, { label: f.label, delta: f.delta ?? 0 });
  for (const g of p.options ?? []) for (const v of g.values) m.set(`${g.id}/${v.id}`, { label: { fr: `${g.label.fr} : ${v.label.fr}`, en: `${g.label.en}: ${v.label.en}` }, delta: v.delta ?? 0 });
  return m;
}

export function priceChanges(before: Product, after: Product): PriceChange[] {
  const out: PriceChange[] = [];
  const add = (c: PriceChange) => { if (c.before !== c.after) out.push(c); };
  // with the first finish and the first value of each option, as the page opens
  const opening = (p: Product, id: string) => {
    const { finish, choices } = openingConfiguration(p);
    return p.variants.some((v) => v.id === id) ? priceFor({ from: "product", product: priced(p), variant: id, finish, choices }).unit : null;
  };
  const sizes = new Map([...before.variants, ...after.variants].map((v) => [v.id, v.label]));
  for (const [id, label] of sizes) add({ what: "size", id, label, before: opening(before, id), after: opening(after, id) });
  const b = extras(before), a = extras(after);
  for (const [id, x] of new Map([...b, ...a])) {
    const was = b.get(id)?.delta ?? null, now = a.get(id)?.delta ?? null;
    // a free choice that comes or goes changes no price
    if (!was && !now) continue;
    add({ what: "extra", id, label: x.label, before: was, after: now });
  }
  return out;
}

/** names one exact list of changes: the server saves only the list the person said yes to */
export const changesKey = (changes: PriceChange[]) => JSON.stringify(changes.map((c) => [c.what, c.id, c.before, c.after]));

/** the cheapest and dearest way to buy the product; null without a size or with too many combinations to count */
export function priceRange(p: Priced): { from: number; to: number } | null {
  if (!p.variants.length) return null;
  const all = allConfigurations(p)?.filter((c) => !ruleErrors(p, c).length);
  if (!all?.length) return null;
  const prices = all.map((c) => priceFor({ from: "product", product: p, variant: c.size, finish: c.finish, choices: c.choices }).unit);
  return { from: prices.reduce((a, b) => Math.min(a, b)), to: prices.reduce((a, b) => Math.max(a, b)) };
}
