/**
 * The words the kit's controls say by themselves (step buttons, dialog buttons, toast close).
 * Everything a page says (labels, hints, errors) comes in through props, so pages own their text.
 * The admin is written in French today; every control takes `lang` so an English page costs nothing.
 */
export type KitLang = "fr" | "en";

export const KIT_TEXT = {
  fr: {
    decrease: "Diminuer",
    increase: "Augmenter",
    cancel: "Annuler",
    confirm: "Confirmer",
    close: "Fermer",
    required: "obligatoire",
    choose: "Choisir…",
  },
  en: {
    decrease: "Decrease",
    increase: "Increase",
    cancel: "Cancel",
    confirm: "Confirm",
    close: "Close",
    required: "required",
    choose: "Choose…",
  },
} as const satisfies Record<KitLang, Record<string, string>>;

export const kitText = (lang: KitLang = "fr") => KIT_TEXT[lang];
