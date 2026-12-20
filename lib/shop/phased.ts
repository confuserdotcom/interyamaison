// A card's price for each promotion "phase" (CON-81 explains phases; see phaseAt). Worked out on the
// server so the browser never runs priceFor for a card, and never downloads the pricing code, the
// mirror shapes and the rooms that priceFor needs (about 20 KB gzip on every page, CON-352).
// The browser only picks the entry of the phase it is in (PhasedPrice, usePhase).

import { type Priced, lowestPrice, priceFor } from "./pricing";
import { type Deal, type Promotion, changeTimes, phaseMoment } from "./promotions";
import type { PhasePrice } from "./phasePrice";

/**
 * One price per phase, index k = phase k. With no promotion, a single list price. `variant` prices
 * that size; without it, the cheapest size ("from" price), as the cards show it.
 */
export function phasedPrices(p: Priced, promotions: Promotion[], variant?: string): PhasePrice[] {
  const at = (deal: Deal | undefined): PhasePrice => {
    const q = variant ? priceFor({ from: "product", product: p, variant }, undefined, deal) : lowestPrice(p, undefined, deal);
    return q.was ? { unit: q.unit, was: q.was } : { unit: q.unit };
  };
  // the same rule as useDeal: no promotion at all means no deal, so priceFor gives list prices
  if (!promotions.length) return [at(undefined)];
  const times = changeTimes(promotions);
  return Array.from({ length: times.length + 1 }, (_, k) => at({ promotions, now: phaseMoment(times, k) }));
}
