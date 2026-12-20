import type { ProductValues } from "@/lib/admin/productForm";
import { type ChoiceRow, type GroupRow, type ImageRow, type PairRow, type RulePair, type SizeRow, codesOf } from "@/lib/admin/productRows";

/** The product as it is being edited: every row has a key, so moving one never mixes up two fields. */
type K<R> = Omit<R, "key"> & { key: string };
export type SizeDraft = K<SizeRow>;
export type ChoiceDraft = K<ChoiceRow>;
export type GroupDraft = K<Omit<GroupRow, "values">> & { values: ChoiceDraft[] };
export type PairDraft = K<PairRow>;
/**
 * One choice a rule names, by the rows on the page, not their codes: `on` is "size", "finish" or an
 * option's key, `v` a value's key. Renaming a new size changes its code; the rule follows the row.
 * A code the rows no longer have stays as "=code", so the check can say which.
 */
export type RefPair = { key: string; on: string; v: string };
export type RuleDraft = { key: string; when: RefPair[]; not: RefPair[]; fr: string; en: string };
/** a picture, its `shows` picked like a rule's choices */
export type ImageDraft = Omit<ImageRow, "key" | "shows"> & { key: string; shows: RefPair[] };
export type Draft = Omit<ProductValues, "variants" | "finishes" | "options" | "materials" | "rules" | "images"> & {
  variants: SizeDraft[]; finishes: ChoiceDraft[]; options: GroupDraft[]; materials: PairDraft[]; rules: RuleDraft[]; images: ImageDraft[];
};
export type Change<R> = (next: R[] | ((now: R[]) => R[])) => void;
/**
 * Asked before a size, finish, option or option value goes (CON-311): `on` and `v` as photos name it
 * (no `v`: the whole option). Returns true when photos name it and the page asks first; `remove`
 * then takes the row away, and `also.undo` runs with the toast's "Annuler".
 */
export type Guard = (at: { on: string; v?: string; name: string }, remove: (also?: { undo: () => void }) => void) => boolean;
/** the message under a field, by its path with the row's key: "variants.s0.price" */
export type ErrorAt = (path: string) => string | undefined;

let made = 0;
/** a key for a row added on the page; rows that come from the server get theirs from their place, so both renders agree */
export const newKey = () => `n${made++}`;
const keyed = <R,>(rows: R[], p: string) => rows.map((r, i) => ({ ...r, key: `${p}${i}` }));

/** `seq` sets the rows of each save apart: "Annuler" on an older toast cannot bring back a row twice */
export function toDraft(v: ProductValues, seq: number): Draft {
  const p = seq ? `${seq}-` : "";
  const d = {
    ...v, variants: keyed(v.variants, `${p}s`), finishes: keyed(v.finishes, `${p}f`), materials: keyed(v.materials, `${p}m`),
    options: v.options.map((g, i) => ({ ...g, key: `${p}o${i}`, values: keyed(g.values, `${p}o${i}v`) })),
  };
  const ref = (x: RulePair, i: number, at: string): RefPair => {
    const on = x.k === "size" || x.k === "finish" ? x.k : d.options.find((g) => g.id === x.k)?.key ?? (x.k && `=${x.k}`);
    const rows = on === "size" ? d.variants : on === "finish" ? d.finishes : d.options.find((g) => g.key === on)?.values ?? [];
    return { key: `${at}${i}`, on, v: rows.find((r) => r.id === x.v)?.key ?? (x.v && `=${x.v}`) };
  };
  return {
    ...d,
    rules: v.rules.map((r, i) => ({ key: `${p}r${i}`, when: r.when.map((x, j) => ref(x, j, `${p}r${i}w`)), not: r.not.map((x, j) => ref(x, j, `${p}r${i}n`)), fr: r.fr, en: r.en })),
    images: v.images.map((im, i) => ({ ...im, key: `${p}i${i}`, shows: im.shows.map((x, j) => ref(x, j, `${p}i${i}s`)) })),
  };
}

/** the rows a rule can name, each with the code the save gives it: what the pickers offer */
export type RuleTarget = { on: string; code: string; group?: GroupDraft; values: { row: { key: string; fr: string; en: string }; code: string }[] };
export function ruleTargets(d: Draft): RuleTarget[] {
  const c = codesOf(d);
  const rows = (xs: { key: string; fr: string; en: string }[], codes: string[]) => xs.map((r, i) => ({ row: r, code: codes[i] })).filter((x) => x.code);
  return [
    { on: "size", code: "size", values: rows(d.variants, c.sizes) },
    ...(d.finishes.length ? [{ on: "finish", code: "finish", values: rows(d.finishes, c.finishes) }] : []),
    ...d.options.flatMap((g, i) => (c.options[i].id ? [{ on: g.key, code: c.options[i].id, group: g, values: rows(g.values, c.options[i].values) }] : [])),
  ];
}

/** a picked choice as its codes; a row removed since gives "", which the check asks to pick again */
function toPair(x: RefPair, targets: RuleTarget[]): RulePair {
  if (x.on.startsWith("=")) return { k: x.on.slice(1), v: x.v.startsWith("=") ? x.v.slice(1) : "" };
  const t = targets.find((y) => y.on === x.on);
  if (!t) return { k: "", v: x.v ? "?" : "" };
  return { k: t.code, v: x.v.startsWith("=") ? x.v.slice(1) : t.values.find((y) => y.row.key === x.v)?.code ?? "" };
}

export const blankChoice = (): ChoiceDraft => ({ key: newKey(), id: "", fr: "", en: "", swatch: "", delta: "" });
export const addKeys = (g: GroupRow): GroupDraft => ({ ...g, key: newKey(), values: g.values.map((v) => ({ ...v, key: newKey() })) });

function bare<R extends { key: string }>(r: R): Omit<R, "key"> {
  const copy: Partial<R> = { ...r };
  delete copy.key;
  return copy as Omit<R, "key">;
}

/** what is sent: the fields without the page's own keys */
export function toValues(d: Draft): ProductValues {
  const targets = ruleTargets(d);
  return {
    ...d, variants: d.variants.map(bare), finishes: d.finishes.map(bare), materials: d.materials.map(bare), options: d.options.map((g) => ({ ...bare(g), values: g.values.map(bare) })),
    rules: d.rules.map((r) => ({ when: r.when.map((x) => toPair(x, targets)), not: r.not.map((x) => toPair(x, targets)), fr: r.fr, en: r.en })),
    images: d.images.map((im) => ({ ...bare(im), shows: im.shows.map((x) => toPair(x, targets)) })),
  };
}

/** "variants.2.price" to "variants.<key of row 2>.price": a message stays with its row when the rows move */
export function byKey(errors: Record<string, string>, d: Draft): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).map(([path, m]) => {
    const [list, i, ...rest] = path.split(".");
    if (i === undefined || !(list === "variants" || list === "finishes" || list === "options" || list === "rules" || list === "images")) return [path, m];
    if (list === "options" && rest[0] === "values" && rest[1] !== undefined) rest[1] = d.options[Number(i)]?.values[Number(rest[1])]?.key ?? rest[1];
    return [[list, d[list][Number(i)]?.key ?? i, ...rest].join("."), m];
  }));
}
