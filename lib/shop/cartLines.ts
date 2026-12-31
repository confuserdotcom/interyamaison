import { type CartLine, type LiveLine } from "./order";
import { liveLines } from "./priceLine";
import type { Priced } from "./pricing";
import type { Deal } from "./promotions";
import type { ShopSettings } from "./settings";

/**
 * The cart's lines as the cart and the checkout show them. When the catalogue could not be read
 * (getCatalogue's `unreadable`), no line can be priced or judged against it: every line comes back
 * as stored, none marked `gone`, and the page shows no price (CON-279). Otherwise, liveLines.
 */
export function cartLines(
  lines: CartLine[], unreadable: boolean, products: Priced[], s: Pick<ShopSettings, "rates">, deal?: Deal, lang: "fr" | "en" = "fr",
): LiveLine[] {
  return unreadable ? lines.map((l) => ({ ...l })) : liveLines(lines, products, s, deal, lang);
}
