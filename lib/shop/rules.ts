import { type OptionRule, type Product, finishOf } from "./catalog";
import { type Choices, defaultChoices, resolveChoices } from "./choices";

/**
 * Which options go together (ADR 0014). A rule on a product reads: when every value in
 * `if` is chosen, none of the values in `not` may be. Keys are option group ids, plus
 * `size` (a size id) and `finish`. A rule never changes a price: only priceFor prices.
 *
 * - The server refuses a configuration that breaks a rule (`resolveConfiguration`).
 * - The product page moves a clashing choice and says why (`settle`).
 * - The admin and the sheets refuse a rule that cannot work (`checkRules`).
 */

/** one product as chosen: its size, its finish and its option choices */
export type Configuration = { size: string; finish?: string; choices: Choices };
type Ruled = Pick<Product, "variants" | "finishes" | "options" | "config" | "rules">;

/** the keys a rule can name besides option group ids */
const SIZE = "size", FINISH = "finish";
/** past this many configurations, the save check would be slow: such a product is refused (ADR 0014) */
export const CHECK_CAP = 5000;

const valueAt = (c: Configuration, key: string) => (key === SIZE ? c.size : key === FINISH ? c.finish : c.choices[key]);
const withValue = (c: Configuration, key: string, v: string): Configuration =>
  key === SIZE ? { ...c, size: v } : key === FINISH ? { ...c, finish: v } : { ...c, choices: { ...c.choices, [key]: v } };

/** every key a rule may name on this product, each with its values in the product's order */
export function ruleKeys(p: Pick<Product, "variants" | "finishes" | "options">): Map<string, string[]> {
  const m = new Map<string, string[]>([[SIZE, p.variants.map((v) => v.id)]]);
  if (p.finishes?.length) m.set(FINISH, p.finishes.map((f) => f.id));
  for (const g of p.options ?? []) m.set(g.id, g.values.map((v) => v.id));
  return m;
}

const applies = (r: OptionRule, c: Configuration) => Object.entries(r.if).every(([k, v]) => valueAt(c, k) === v);
const clashing = (r: OptionRule, c: Configuration) => Object.entries(r.not).filter(([k, vs]) => vs.includes(valueAt(c, k) ?? "")).map(([k]) => k);

/** the rules a configuration breaks; empty when it is allowed */
export function ruleErrors(p: Pick<Product, "rules">, c: Configuration): OptionRule[] {
  return (p.rules ?? []).filter((r) => applies(r, c) && clashing(r, c).length > 0);
}

/** what the product page opens on: the first size, the first finish, the first value of each group */
export function openingConfiguration(p: Pick<Product, "variants" | "finishes" | "options">): Configuration {
  return { size: p.variants[0]?.id ?? "", finish: p.finishes?.[0]?.id, choices: defaultChoices(p) };
}

export type Resolved =
  | { ok: true; configuration: Configuration }
  | { ok: false; reason: "unknown" }
  | { ok: false; reason: "rule"; rule: OptionRule };

/**
 * The configuration a cart line or a link names, checked in one place: the size and the
 * finish exist, every option value exists (groups not sent take their first value), and
 * no rule is broken. Refused, never corrected: the client must see what they buy (CON-99).
 */
export function resolveConfiguration(p: Ruled, sent: { size?: string; finish?: string; choices?: Choices }): Resolved {
  const size = p.variants.find((v) => v.id === sent.size);
  const finish = finishOf(p, sent.finish);
  const choices = resolveChoices(p, sent.choices);
  if (!size || (sent.finish && !finish) || !choices) return { ok: false, reason: "unknown" };
  const configuration: Configuration = { size: size.id, ...(finish ? { finish: finish.id } : {}), choices };
  const [rule] = ruleErrors(p, configuration);
  return rule ? { ok: false, reason: "rule", rule } : { ok: true, configuration };
}

/** a choice the page changed by itself, and the rule that made it */
export type Moved = { key: string; from: string; to: string; rule: OptionRule };

/**
 * The configuration with every clash removed, for the product page. The value the client
 * just picked (`kept`) stays; each other clashing choice moves to its first value, in the
 * product's order, that breaks fewer rules. The client is never left at a dead end, and
 * is told what moved (ADR 0014). With no rule, the configuration comes back as it was.
 */
export function settle(p: Ruled, c: Configuration, kept?: string): { configuration: Configuration; moved: Moved[] } {
  const keys = ruleKeys(p);
  const moved: Moved[] = [];
  let cur = c;
  // each round fixes one clash; a product's rules are few, so this ends long before the limit
  for (let round = 0; round < 32; round++) {
    const [rule] = ruleErrors(p, cur);
    if (!rule) break;
    const clash = clashing(rule, cur).filter((k) => k !== kept);
    // the clash is the value just picked: move what the rule depends on instead
    const candidates = clash.length ? clash : Object.keys(rule.if).filter((k) => k !== kept);
    let best: { c: Configuration; key: string; broken: number } | null = null;
    for (const key of candidates)
      for (const v of keys.get(key) ?? []) {
        if (v === valueAt(cur, key)) continue;
        const next = withValue(cur, key, v);
        const broken = ruleErrors(p, next).length;
        if (!best || broken < best.broken) best = { c: next, key, broken };
        if (broken === 0) break;
      }
    if (!best) break;
    moved.push({ key: best.key, from: valueAt(cur, best.key) ?? "", to: valueAt(best.c, best.key) ?? "", rule });
    cur = best.c;
  }
  return { configuration: cur, moved };
}

/** every configuration of the product, or null past `cap` */
export function allConfigurations(p: Pick<Product, "variants" | "finishes" | "options">, cap = CHECK_CAP): Configuration[] | null {
  const keys = [...ruleKeys(p)].filter(([, vs]) => vs.length);
  const count = keys.reduce((n, [, vs]) => n * vs.length, 1);
  if (count > cap) return null;
  let out: Configuration[] = [{ size: "", choices: {} }];
  for (const [k, vs] of keys) out = out.flatMap((c) => vs.map((v) => withValue(c, k, v)));
  return out;
}

/**
 * What is wrong with a product's rules, as facts: `rule` is the rule's place in `p.rules`, absent
 * when the fault is the whole set's. The admin page words them with the product's own names
 * (CON-170); `checkRules` words them in French with the codes, for the sheets.
 */
export type RuleFault =
  | { rule: number; kind: "unknown-key"; key: string; keys: string[] }
  | { rule: number; kind: "unknown-value"; key: string; value: string; side: "if" | "not"; values: string[] }
  | { rule: number; kind: "no-if" | "no-not" | "no-why" }
  | { rule: number; kind: "both-sides"; key: string }
  | { rule?: undefined; kind: "opening" | "too-many" }
  | { rule?: undefined; kind: "never"; key: string; value: string };

export function ruleFaults(p: Ruled): RuleFault[] {
  const rules = p.rules ?? [];
  if (!rules.length) return [];
  const faults: RuleFault[] = [];
  const keys = ruleKeys(p);
  rules.forEach((r, rule) => {
    const names = (side: Record<string, string | string[]>, which: "if" | "not") => {
      for (const [key, vs] of Object.entries(side)) {
        const known = keys.get(key);
        if (!known) { faults.push({ rule, kind: "unknown-key", key, keys: [...keys.keys()] }); continue; }
        for (const value of [vs].flat()) if (!known.includes(value)) faults.push({ rule, kind: "unknown-value", key, value, side: which, values: known });
      }
    };
    if (!Object.keys(r.if).length) faults.push({ rule, kind: "no-if" });
    if (!Object.values(r.not).flat().length) faults.push({ rule, kind: "no-not" });
    names(r.if, "if");
    names(r.not, "not");
    for (const key of Object.keys(r.not)) if (key in r.if) faults.push({ rule, kind: "both-sides", key });
    if (!r.why.fr.trim() || !r.why.en.trim()) faults.push({ rule, kind: "no-why" });
  });
  if (faults.length) return faults;
  if (ruleErrors(p, openingConfiguration(p)).length) faults.push({ kind: "opening" });
  const all = allConfigurations(p);
  if (!all) return [...faults, { kind: "too-many" }];
  const allowed = all.filter((c) => !ruleErrors(p, c).length);
  for (const [key, vs] of keys)
    for (const value of vs)
      if (!allowed.some((c) => valueAt(c, key) === value)) faults.push({ kind: "never", key, value });
  return faults;
}

/** one fault in French with the codes, as the sheets and `npm run catalogue:check` say it */
export function faultText(f: RuleFault): string {
  const n = f.rule === undefined ? "" : `Règle ${f.rule + 1} : `;
  switch (f.kind) {
    case "unknown-key": return `${n}« ${f.key} » n’est pas un choix de ce produit (${f.keys.join(", ")}).`;
    case "unknown-value": return `${n}« ${f.key}=${f.value} » ${f.side === "if" ? "dans « si »" : "dans « alors pas »"}, ce produit n’a pas cette valeur (${f.values.join(", ")}).`;
    case "no-if": return `${n}dites quand elle s’applique (« si … »).`;
    case "no-not": return `${n}dites ce qui n’est pas possible (« alors pas … »).`;
    case "both-sides": return `${n}« ${f.key} » est à la fois dans « si » et dans « alors pas ».`;
    case "no-why": return `${n}la raison, en français et en anglais (le client la lit).`;
    case "opening": return "Le choix proposé à l’ouverture (première taille, première finition, premier choix de chaque option) est interdit par une règle : changez l’ordre ou la règle.";
    case "too-many": return `Trop de combinaisons pour vérifier les règles (plus de ${CHECK_CAP}) : séparez ce produit en plusieurs.`;
    case "never": return `« ${f.key}=${f.value} » ne peut jamais être choisi : les règles l’interdisent avec tout le reste.`;
  }
}

/**
 * What is wrong with a product's rules, in French for the admin and the sheets. Empty when
 * nothing is. Run on save, by `npm run catalogue:check`, and on every seed product in CI.
 */
export function checkRules(p: Ruled): string[] {
  return ruleFaults(p).map(faultText);
}

/** how many of the product's configurations one rule takes away, out of how many; null past the cap */
export function ruleReach(p: Pick<Product, "variants" | "finishes" | "options">, r: OptionRule): { removed: number; of: number } | null {
  const all = allConfigurations(p);
  return all && { removed: all.filter((c) => ruleErrors({ rules: [r] }, c).length).length, of: all.length };
}

/**
 * Rules as text, for the admin form and the sheets: one rule per line,
 *   size=60 -> antifog=yes | L’anti-buée commence à Ø 80 cm. | Anti-fog starts at Ø 80 cm.
 * Left of "->": when it applies. Right: what is then not possible; one key can be named
 * twice (`led=none, led=warm`). Then the reason in French and in English.
 */
export function rulesToText(rules: OptionRule[] = []): string {
  const pairs = (m: Record<string, string | string[]>) => Object.entries(m).flatMap(([k, vs]) => [vs].flat().map((v) => `${k}=${v}`)).join(", ");
  return rules.map((r) => `${pairs(r.if)} -> ${pairs(r.not)} | ${r.why.fr} | ${r.why.en}`).join("\n");
}

/** `a=b, c=d` as pairs; null when a part is not `key=value` */
export function readPairs(s: string): [string, string][] | null {
  const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
  const out = parts.map((x) => x.split("=").map((y) => y.trim()));
  return out.every((x) => x.length === 2 && x[0] && x[1]) ? (out as [string, string][]) : null;
}

/** one rule from its parts, or what is wrong with them */
export function readRule(when: string, not: string, fr: string, en: string): OptionRule | string {
  const a = readPairs(when), b = readPairs(not);
  if (!a || !b) return `écrivez les choix comme « size=60, antifog=yes » (code=valeur, séparés par des virgules).`;
  const ifs: Record<string, string> = {};
  for (const [k, v] of a) {
    if (k in ifs) return `« ${k} » apparaît deux fois dans « si » : une règle ne s’applique qu’à une valeur par choix.`;
    ifs[k] = v;
  }
  const nots: Record<string, string[]> = {};
  for (const [k, v] of b) (nots[k] ??= []).push(v);
  return { if: ifs, not: nots, why: { fr: fr.trim(), en: en.trim() } };
}

/** the text back into rules; the first unreadable line is the error */
export function textToRules(text: string): { rules: OptionRule[]; error?: string } {
  const rules: OptionRule[] = [];
  for (const [i, raw] of text.split("\n").map((l) => l.trim()).entries()) {
    if (!raw) continue;
    const [cond = "", fr = "", en = ""] = raw.split("|").map((x) => x.trim());
    const [when, not, extra] = cond.split("->");
    if (not === undefined || extra !== undefined) return { rules, error: `Ligne ${i + 1} : écrivez « si -> alors pas | raison FR | raison EN », par exemple « size=60 -> antifog=yes | … | … ».` };
    const r = readRule(when, not, fr, en);
    if (typeof r === "string") return { rules, error: `Ligne ${i + 1} : ${r}` };
    rules.push(r);
  }
  return { rules };
}
