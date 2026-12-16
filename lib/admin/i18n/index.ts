import type { AdminLang } from "../lang";
import { type T, frT, make } from "./core";
import { EN } from "./en";

/**
 * The admin's words in the person's language (CON-109..113, ADR 0017).
 *
 * Pages keep their French where it is used and wrap it: `t("Annuler la commande")`. English
 * lives in one dictionary (`en.ts`) keyed by that French, so the same French is always the same
 * English, and the whole vocabulary reads in one file (`docs/ADMIN-GLOSSARY.md` holds the word
 * choices). `i18n.test.ts` reads the admin's source and fails when a `t("…")` has no English, or
 * the English drops a `{placeholder}`.
 *
 * A French text that reaches a page from elsewhere (a status label in `lib/`, a message from a
 * server action) goes through `t(value)` too: its label map is listed in `labels.ts`, or it is
 * written as `fr("…")` where it is made, so the same test checks it.
 */
export type { T, Vars } from "./core";
export { fr, frT } from "./core";

const enT = make("en", (s) => EN[s] ?? s);

/** `t` for one language; the same function every time, so it is safe in a hook's deps */
export const translator = (lang: AdminLang): T => (lang === "en" ? enT : frT);

/** the locale for dates spelled out in words (weekday, month) */
export const LOCALE: Record<AdminLang, string> = { fr: "fr-FR", en: "en-GB" };
