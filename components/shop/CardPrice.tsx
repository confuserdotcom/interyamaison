import { getPromotions } from "@/lib/shop/data";
import { phasedPrices } from "@/lib/shop/phased";
import type { Priced } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { PhasedPrice } from "./PhasedPrice";

/**
 * A catalogue price on a server-rendered page, with the promotion running now (CON-81): one size's
 * price, or with `from` the cheapest size ("from 1 200 DH") as the cards show it.
 *
 * A server component (CON-352): priceFor runs here, once per promotion phase, and the browser only
 * picks the phase it is in. The promotions are the shop frame's own (same cached list), so the
 * phases match the ones DealProvider counts.
 */
export async function CardPrice({ p, lang, from, variant }: { p: Priced; lang: Locale; from?: string; variant?: string }) {
  const prices = phasedPrices(p, await getPromotions(), variant);
  return <PhasedPrice prices={prices} lang={lang} from={from && p.variants.length > 1 ? from : undefined} />;
}
