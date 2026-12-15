import type { AdminLang } from "../lang";

/**
 * The translator's shape, and French as is (ADR 0017). Kept apart from the English dictionary so a
 * helper in `lib/` can take a `t` (default `frT`) without pulling every English word into its bundle.
 */
export type Vars = Record<string, string | number>;
export type T = ((fr: string, vars?: Vars) => string) & {
  /** a count with the right singular or plural: French says "0 commande", English "0 orders" */
  n: (count: number, one: string, many: string, vars?: Vars) => string;
  lang: AdminLang;
};

export const fill = (s: string, vars?: Vars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;

/** build a `t` from a word lookup */
export function make(lang: AdminLang, word: (fr: string) => string): T {
  const t = ((fr: string, vars?: Vars) => fill(word(fr), vars)) as T;
  t.n = (count, one, many, vars) => {
    const single = lang === "fr" ? Math.abs(count) < 2 : count === 1;
    return fill(word(single ? one : many), { n: count, ...vars });
  };
  t.lang = lang;
  return t;
}

/** French as written: the default for a helper nobody passed a `t` */
export const frT: T = make("fr", (s) => s);

/**
 * Marks a French text made outside a page (a form check in `lib/`, a server action's message)
 * that a page shows through `t(value)`. It returns the text as is; the test collects it so the
 * English is never missing.
 */
export const fr = (s: string) => s;
