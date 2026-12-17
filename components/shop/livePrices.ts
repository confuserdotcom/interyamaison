"use client";

import { useMemo } from "react";
import { type CartLine, type LiveLine, liveLines } from "@/lib/shop/order";
import type { Priced, Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { useDeal } from "./Deal";

/**
 * The cart's lines priced again in the browser, the same way the checkout prices them on the
 * server (priceLine, with the promotion running now), so the cart shows what will be charged
 * (CON-81). A line the catalogue no longer sells comes back marked `gone` (CON-106); the server
 * refuses the order until it is removed (CON-99).
 */
export function useLivePrices(lines: CartLine[], products: Priced[], rates: Rates, lang: Locale): LiveLine[] {
  const deal = useDeal();
  return useMemo(() => liveLines(lines, products, { rates }, deal, lang), [lines, products, rates, deal, lang]);
}
