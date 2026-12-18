import type { OptionGroup, OptionValue, Product } from "./catalog";

/**
 * The option choices of one catalogue line: group id to value id (CON-156).
 * Size and finish keep their own fields; these are the groups in `product.options`.
 */
export type Choices = Record<string, string>;

/** ids the line already uses for its own fields, or that a picture's `shows` uses for them (ADR 0013) */
const RESERVED = ["size", "finish", "variant", "qty"];
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

const groupsOf = (p: Pick<Product, "options">): OptionGroup[] => p.options ?? [];

/** the first value of each group: what the product page opens on */
export function defaultChoices(p: Pick<Product, "options">): Choices {
  return Object.fromEntries(groupsOf(p).filter((g) => g.values.length).map((g) => [g.id, g.values[0].id]));
}

/**
 * Every group of the product with a value: the sent ones, the first value for any not sent.
 * Null when a sent group or value is not one the product offers: such a line is refused,
 * never priced as something else (CON-99).
 */
export function resolveChoices(p: Pick<Product, "options">, sent: Choices | undefined): Choices | null {
  const out = defaultChoices(p);
  for (const [g, v] of Object.entries(sent ?? {})) {
    const group = groupsOf(p).find((x) => x.id === g);
    if (!group || !group.values.some((x) => x.id === v)) return null;
    out[g] = v;
  }
  return out;
}

/** the chosen value of each group, in the product's order */
export function chosenValues(p: Pick<Product, "options">, c: Choices): { group: OptionGroup; value: OptionValue }[] {
  return groupsOf(p).flatMap((group) => {
    const value = group.values.find((x) => x.id === c[group.id]);
    return value ? [{ group, value }] : [];
  });
}

/** the supplements of the chosen values, in dirhams; only priceFor adds it to a price */
export const choicesDelta = (p: Pick<Product, "options">, c: Choices) =>
  chosenValues(p, c).reduce((n, x) => n + (x.value.delta ?? 0), 0);

/** the chosen values as words, for the cart line and the order */
export const choiceLabels = (p: Pick<Product, "options">, c: Choices, lang: "fr" | "en") =>
  chosenValues(p, c).map((x) => x.value.label[lang]);

/**
 * The option groups that change how the piece looks but that the 3D studio does not draw: no
 * `studio` parameter carries their value into the studio link (CON-169). The product page says so
 * next to "See it in 3D"; the admin and `catalogue:check` warn. A warning only: a product may still
 * sell an option the 3D view does not show. Empty for a product the studio does not open.
 */
export function unseenInStudio(p: Pick<Product, "config" | "options">): OptionGroup[] {
  if (!p.config) return [];
  return groupsOf(p).filter((g) => g.looks !== false && !g.studio);
}

/** two choice maps say the same thing, whatever the key order */
export function sameChoices(a: Choices | undefined, b: Choices | undefined) {
  const ka = Object.keys(a ?? {}), kb = Object.keys(b ?? {});
  return ka.length === kb.length && ka.every((k) => a![k] === b?.[k]);
}

/**
 * What is wrong with a product's option groups, in French for the admin. Empty when
 * nothing is. Run on save and, through a unit test, on every seed product.
 */
export function checkOptions(p: Pick<Product, "options">): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const g of groupsOf(p)) {
    if (!ID.test(g.id)) errors.push(`Option « ${g.id} » : id en minuscules, chiffres et tirets.`);
    if (RESERVED.includes(g.id)) errors.push(`Option « ${g.id} » : cet id est réservé (taille, finition).`);
    if (seen.has(g.id)) errors.push(`Option « ${g.id} » : en double.`);
    seen.add(g.id);
    if (!g.label.fr.trim() || !g.label.en.trim()) errors.push(`Option « ${g.id} » : libellé en français et en anglais.`);
    if (g.values.length < 2) errors.push(`Option « ${g.id} » : au moins deux choix.`);
    const vals = new Set<string>();
    for (const v of g.values) {
      if (!ID.test(v.id)) errors.push(`Option « ${g.id} », choix « ${v.id} » : id en minuscules, chiffres et tirets.`);
      if (vals.has(v.id)) errors.push(`Option « ${g.id} », choix « ${v.id} » : en double.`);
      vals.add(v.id);
      if (!v.label.fr.trim() || !v.label.en.trim()) errors.push(`Option « ${g.id} », choix « ${v.id} » : libellé en français et en anglais.`);
      if (v.delta != null && !(Number.isInteger(v.delta) && v.delta >= 0)) errors.push(`Option « ${g.id} », choix « ${v.id} » : supplément en DH entiers, 0 ou plus.`);
    }
  }
  return errors;
}
