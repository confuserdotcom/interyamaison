import type { ProductValues } from "@/lib/admin/productForm";
import type { ChoiceRow, GroupRow, PairRow, SizeRow } from "@/lib/admin/productRows";

/** The product as it is being edited: every row has a key, so moving one never mixes up two fields. */
type K<R> = Omit<R, "key"> & { key: string };
export type SizeDraft = K<SizeRow>;
export type ChoiceDraft = K<ChoiceRow>;
export type GroupDraft = K<Omit<GroupRow, "values">> & { values: ChoiceDraft[] };
export type PairDraft = K<PairRow>;
export type Draft = Omit<ProductValues, "variants" | "finishes" | "options" | "materials"> & { variants: SizeDraft[]; finishes: ChoiceDraft[]; options: GroupDraft[]; materials: PairDraft[] };
export type Change<R> = (next: R[] | ((now: R[]) => R[])) => void;
/** the message under a field, by its path with the row's key: "variants.s0.price" */
export type ErrorAt = (path: string) => string | undefined;

let made = 0;
/** a key for a row added on the page; rows that come from the server get theirs from their place, so both renders agree */
export const newKey = () => `n${made++}`;
const keyed = <R,>(rows: R[], p: string) => rows.map((r, i) => ({ ...r, key: `${p}${i}` }));

/** `seq` sets the rows of each save apart: "Annuler" on an older toast cannot bring back a row twice */
export function toDraft(v: ProductValues, seq: number): Draft {
  const p = seq ? `${seq}-` : "";
  return {
    ...v, variants: keyed(v.variants, `${p}s`), finishes: keyed(v.finishes, `${p}f`), materials: keyed(v.materials, `${p}m`),
    options: v.options.map((g, i) => ({ ...g, key: `${p}o${i}`, values: keyed(g.values, `${p}o${i}v`) })),
  };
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
  return { ...d, variants: d.variants.map(bare), finishes: d.finishes.map(bare), materials: d.materials.map(bare), options: d.options.map((g) => ({ ...bare(g), values: g.values.map(bare) })) };
}

/** "variants.2.price" to "variants.<key of row 2>.price": a message stays with its row when the rows move */
export function byKey(errors: Record<string, string>, d: Draft): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).map(([path, m]) => {
    const [list, i, ...rest] = path.split(".");
    if (i === undefined || !(list === "variants" || list === "finishes" || list === "options")) return [path, m];
    if (list === "options" && rest[0] === "values" && rest[1] !== undefined) rest[1] = d.options[Number(i)]?.values[Number(rest[1])]?.key ?? rest[1];
    return [[list, d[list][Number(i)]?.key ?? i, ...rest].join("."), m];
  }));
}
