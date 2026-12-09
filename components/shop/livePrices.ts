"use client";

import { useMemo } from "react";
import { type CartLine, priceLine } from "@/lib/shop/order";
import type { Priced, Rates } from "@/lib/shop/pricing";
import { useDeal } from "./Deal";

/**
 * The cart's lines priced again in the browser, the same way the checkout prices them on the
 * server (priceLine, with the promotion running now), so the cart shows what will be charged
 * (CON-81). A line the catalogue no longer has keeps its stored price; the server drops it.
 */
export function useLivePrices(lines: CartLine[], products: Priced[], rates: Rates): CartLine[] {
  const deal = useDeal();
  return useMemo(() => lines.map((l) => priceLine(l, products, { rates }, deal) ?? l), [lines, products, rates, deal]);
}
