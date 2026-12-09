"use client";

import { type Priced, lowestPrice, priceFor } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { useDeal } from "./Deal";
import { Price } from "./Price";

/**
 * A catalogue price on a server-rendered page, with the promotion running now (CON-81): one size's
 * price, or with `from` the cheapest size ("from 1 200 DH") as the cards show it.
 */
export function CardPrice({ p, lang, from, variant }: { p: Priced; lang: Locale; from?: string; variant?: string }) {
  const deal = useDeal();
  const q = variant ? priceFor({ from: "product", product: p, variant }, undefined, deal) : lowestPrice(p, undefined, deal);
  return <>{from && p.variants.length > 1 ? `${from} ` : ""}<Price unit={q.unit} was={q.was} lang={lang} /></>;
}
