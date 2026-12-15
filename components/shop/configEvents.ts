import type { Configuration } from "@/lib/shop/rules";

/**
 * How the buy box tells the gallery what the client is choosing (ADR 0013, CON-159). Both live on
 * `window`, as the two sit apart in the page:
 * - "product:config": the configuration now chosen, after the rules settled it, with the 3D
 *   studio's query for it; the gallery shows the pictures that match it.
 * - "product:peek": a choice under the pointer or the keyboard focus, as it would settle; the
 *   gallery fetches that configuration's first picture early, so the swap is instant.
 */
export type ConfigDetail = { configuration: Configuration; studio: string | null };
export const CONFIG_EVENT = "product:config";
export const PEEK_EVENT = "product:peek";

export const announce = (type: typeof CONFIG_EVENT | typeof PEEK_EVENT, detail: ConfigDetail) =>
  window.dispatchEvent(new CustomEvent<ConfigDetail>(type, { detail }));
