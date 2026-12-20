import { fill, type Vars } from "@/lib/admin/i18n/core";

/**
 * The promotion commands' messages (CON-80, moved here by CON-329). The commands answer in French,
 * like every command; the promotions screen passes its language to its actions, which give the
 * English with `promoSay`. Kept apart from the admin dictionary because the screen shows them as is.
 */
export const PROMO_WORDS = {
  fr: {
    stale: "Cette promotion a changé depuis l'ouverture de la page. Rien n'a été enregistré : rechargez la page.",
    denied: "Vous n'avez pas le droit de gérer les promotions, ou la double vérification n'est pas terminée.",
    overCap: "Au-dessus du plafond fixé par le propriétaire ({cap}). Baissez la remise, ou demandez au propriétaire de relever le plafond.",
    failed: "La promotion n'a pas été enregistrée. Réessayez.",
    unknown: "Promotion introuvable.",
    capDenied: "Seul le propriétaire, après la double vérification, change le plafond.",
    capBad: "Un pourcentage de 1 à 90, et un montant plus grand que 0.",
    capStale: "Le plafond a changé depuis l'ouverture de la page. Rechargez-la.",
    capFailed: "Le plafond n'a pas été enregistré. Réessayez.",
  },
  en: {
    stale: "This promotion changed since the page was opened. Nothing was saved: reload the page.",
    denied: "You may not manage promotions, or the second sign-in step is not done.",
    overCap: "Above the cap the owner set ({cap}). Lower the discount, or ask the owner to raise the cap.",
    failed: "The promotion was not saved. Try again.",
    unknown: "Promotion not found.",
    capDenied: "Only the owner, after the second sign-in step, changes the cap.",
    capBad: "A percentage from 1 to 90, and an amount above 0.",
    capStale: "The cap changed since the page was opened. Reload it.",
    capFailed: "The cap was not saved. Try again.",
  },
} as const;

export type PromoWord = keyof (typeof PROMO_WORDS)["fr"];

/** a command's French message in the screen's language; text from elsewhere is passed through */
export function promoSay(lang: "fr" | "en", french: string, vars?: Vars): string {
  const key = (Object.keys(PROMO_WORDS.fr) as PromoWord[]).find((k) => PROMO_WORDS.fr[k] === french);
  return fill(key ? PROMO_WORDS[lang][key] : french, vars);
}
