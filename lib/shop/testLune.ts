import type { Product } from "./catalog";
import { SEED_PRODUCTS } from "./seed";

/**
 * For tests only: the round mirror with an option that costs more and a rule about it (ADR 0014). The shop
 * sold one like it until the atelier stopped making anti-fog (2026-12-30, CON-167); options and rules still
 * have to work for the next thing the owner adds.
 */
export const LUNE: Product = {
  ...SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!,
  options: [{
    id: "antifog", label: { fr: "Anti-buée", en: "Anti-fog" }, studio: "fog", looks: false,
    values: [{ id: "no", label: { fr: "Sans", en: "Without" }, studio: null }, { id: "yes", label: { fr: "Avec anti-buée", en: "With anti-fog" }, delta: 450, studio: "1" }],
  }],
  rules: [{ if: { size: "60" }, not: { antifog: ["yes"] }, why: { fr: "L’anti-buée commence à Ø 80 cm.", en: "Anti-fog starts at Ø 80 cm." } }],
};
/** the catalogue with that mirror in place of the one it sells */
export const WITH_LUNE: Product[] = SEED_PRODUCTS.map((p) => (p.slug === LUNE.slug ? LUNE : p));
