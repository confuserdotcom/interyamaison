// How a catalogue line reads. Its own file so the product page's buy box can name a line without
// pulling the order code (zod, the design document) into the browser (CON-352).

import type { Finish, Variant } from "./catalog";
import { type Choices, choiceLabels } from "./choices";
import type { Priced } from "./pricing";

/** how a catalogue line reads in the cart, the order and the atelier's e-mail */
export function productLineText(p: Pick<Priced, "name" | "kind" | "options">, v: Pick<Variant, "label">, f: Pick<Finish, "label"> | undefined, lang: "fr" | "en", choices: Choices = {}) {
  return { title: `${p.name} — ${p.kind[lang]}`, detail: [v.label[lang], f?.label[lang], ...choiceLabels(p, choices, lang)].filter(Boolean).join(", ") };
}
