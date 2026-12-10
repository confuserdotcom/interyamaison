"use client";

import { useMemo } from "react";
import { type CartLine, priceLine } from "@/lib/shop/order";
import type { Priced, Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { useDeal } from "./Deal";

/**
 * The cart's lines priced again in the browser, the same way the checkout prices them on the
 * server (priceLine, with the promotion running now), so the cart shows what will be charged
 * (CON-81). A line the catalogue no longer sells keeps its stored price; the server refuses the
 * order until it is removed (CON-99).
 */
export function useLivePrices(lines: CartLine[], products: Priced[], rates: Rates, lang: Locale): CartLine[] {
  const deal = useDeal();
  return useMemo(() => lines.map((l) => priceLine(l, products, { rates }, deal, lang) ?? l), [lines, products, rates, deal, lang]);
}
