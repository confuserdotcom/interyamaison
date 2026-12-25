"use client";

import { type PhasePrice, priceInPhase } from "@/lib/shop/phasePrice";
import type { Locale } from "@/lib/site";
import { usePhase } from "./Deal";
import { Price } from "./Price";

/**
 * A price the server worked out for each promotion phase (lib/shop/phased.ts): the browser only
 * picks the one of the phase it is in, and flips when a promotion starts or ends (CON-81, CON-352).
 */
export function PhasedPrice({ prices, lang, from }: { prices: PhasePrice[]; lang: Locale; from?: string }) {
  const q = priceInPhase(prices, usePhase());
  return <>{from && q.unit ? `${from} ` : ""}<Price unit={q.unit} was={q.was} lang={lang} /></>;
}
