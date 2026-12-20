import { saveProduct } from "./catalogue/saveProduct";
import { setProductOnline } from "./catalogue/setProductOnline";
import { previewPrices } from "./prices/previewPrices";
import { publishPrices } from "./prices/publishPrices";
import { restorePrices } from "./prices/restorePrices";
import { previewPromotion } from "./promotions/previewPromotion";
import { savePromotion } from "./promotions/savePromotion";
import { setPromotionActive } from "./promotions/setPromotionActive";
import { setPromotionCap } from "./promotions/setPromotionCap";
import type { AnyCommand } from "./types";

/**
 * Every command, once. The assistant's tool list and the MCP server are made from this list, never
 * written by hand next to it; registry.test.ts checks each entry.
 */
export const COMMANDS: readonly AnyCommand[] = [
  saveProduct, setProductOnline,
  previewPrices, publishPrices, restorePrices,
  previewPromotion, savePromotion, setPromotionActive, setPromotionCap,
];

export const commandNamed = (name: string): AnyCommand | undefined => COMMANDS.find((c) => c.name === name);
