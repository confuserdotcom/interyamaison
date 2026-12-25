import { fr } from "@/lib/admin/i18n/core";
import type { Finish, Img, ImgSource, OptionGroup, OptionRule, OptionValue, Product, Variant } from "@/lib/shop/catalog";
import { IMG_SOURCES, imgShows } from "@/lib/shop/images";
import { checkOptions } from "@/lib/shop/choices";
import { variantSize } from "@/lib/shop/pricing";
import { codeFrom, readDirhams } from "./codes";

/**
 * A product's sizes, finishes, options, rules and materials as rows of fields (CON-170). They replace the
 * "id | libellé FR | libellé EN | prix" lines of text. A row's code (`id`) is never typed: a stored row
 * keeps the one it has, since orders, pictures and rules name it, and a new row gets one from its name.
 * Amounts stay text until they are read, so a half-typed price is never turned into another number.
 *
 * `key` only tells rows apart on the page. The server drops it.
 */
type Keyed = { key?: string };
export type SizeRow = Keyed & { id: string; fr: string; en: string; price: string; dimsFr: string; dimsEn: string };
/** a finish, or one value of an option. studio: as in OptionValue; left out, the code itself goes to the studio */
export type ChoiceRow = Keyed & { id: string; fr: string; en: string; swatch: string; delta: string; studio?: string | null };
export type GroupRow = Keyed & { id: string; fr: string; en: string; studio: string; looks: boolean; values: ChoiceRow[] };
export type PairRow = Keyed & { fr: string; en: string };
/** one choice a rule names: `k` is "size", "finish" or an option's code, `v` a value's code; "" not picked yet */
export type RulePair = { k: string; v: string };
/** ADR 0014 as a sentence: when every `when` is chosen, none of the `not` may be; the reason is what the client reads */
export type RuleRow = Keyed & { when: RulePair[]; not: RulePair[]; fr: string; en: string };
/**
 * One picture (ADR 0013): `shows` is the choices it shows, picked like a rule's; none means it is
 * shown whatever the client chooses. The file's own facts (size, source, hash, bytes, colour) come
 * from the upload or the photo studio and travel untouched; "" or 0 is "not known".
 */
export type ImageRow = Keyed & {
  src: string; w: number; h: number; fr: string; en: string; shot: string; shows: RulePair[];
  source: string; sha256: string; bytes: number; bg: string;
};

/** where a problem is: "variants.2.price", "options.0.values.1.fr", or a whole list: "variants" */
export type Fault = (path: string, message: string) => void;

const NO_COLOUR = "#cccccc";
const text = (n: number | undefined) => (n ? String(n) : "");

// ---------------------------------------------------------------- product to rows

export const sizeRows = (p: Pick<Product, "variants">): SizeRow[] =>
  p.variants.map((v) => ({ id: v.id, fr: v.label.fr, en: v.label.en, price: String(v.price), dimsFr: v.dims.fr, dimsEn: v.dims.en }));

export const finishRow = (f: Finish): ChoiceRow => ({ id: f.id, fr: f.label.fr, en: f.label.en, swatch: f.swatch, delta: text(f.delta) });

export const groupRow = (g: OptionGroup): GroupRow => ({
  id: g.id, fr: g.label.fr, en: g.label.en, studio: g.studio ?? "", looks: g.looks !== false,
  values: g.values.map((v) => ({ id: v.id, fr: v.label.fr, en: v.label.en, swatch: v.swatch ?? "", delta: text(v.delta), ...(v.studio !== undefined ? { studio: v.studio } : {}) })),
});

const pairsOf = (m: Record<string, string | string[]>): RulePair[] => Object.entries(m).flatMap(([k, vs]) => [vs].flat().map((v) => ({ k, v })));
export const ruleRow = (r: OptionRule): RuleRow => ({ when: pairsOf(r.if), not: pairsOf(r.not), fr: r.why.fr, en: r.why.en });

/** an older picture's single `finish` is read as what it shows, and saved that way */
export const imageRow = (i: Img): ImageRow => ({
  src: i.src, w: i.w, h: i.h, fr: i.alt.fr, en: i.alt.en, shot: i.shot ?? "", shows: pairsOf(imgShows(i)),
  source: i.source ?? "", sha256: i.sha256 ?? "", bytes: i.bytes ?? 0, bg: i.bg ?? "",
});

// ---------------------------------------------------------------- typing a size

/** "60x90", "60*90 cm" and "60 × 90" are written "60 × 90 cm"; "ø80" is "Ø 80 cm"; words stay as typed */
export function tidySize(s: string): string {
  const m = /^\s*(ø|rond|round)?\s*(\d{1,4})(?:\s*[x×*]\s*(\d{1,4}))?\s*(?:cm)?\s*$/i.exec(s);
  if (!m || (m[1] && m[3])) return s.trim();
  return m[3] ? `${Number(m[2])} × ${Number(m[3])} cm` : `${m[1] ? "Ø " : ""}${Number(m[2])} cm`;
}

/**
 * The row once its size has been typed. A code that is a measure ("60x90") is what the 3D studio and
 * the price match on, so it follows the measure: 60 × 90 changed to 70 × 100 is another size, not the
 * old one under a new name. English and the details follow too while they still say the same thing.
 */
export function retitleSize(row: SizeRow, typed: string): SizeRow {
  const fr = tidySize(typed);
  const code = codeFrom(fr);
  const measured = variantSize(code) !== null;
  const follows = (s: string) => !s.trim() || s === row.fr;
  return {
    ...row, fr,
    id: measured && (!row.id || variantSize(row.id)) ? code : row.id,
    en: measured && follows(row.en) ? fr : row.en,
    dimsFr: measured && follows(row.dimsFr) ? fr : row.dimsFr,
    dimsEn: measured && follows(row.dimsEn) ? fr : row.dimsEn,
  };
}

// ---------------------------------------------------------------- rows to product

/** a code not used yet: the name's own, then -2, -3... */
function freeCode(name: string, taken: Set<string>, spare: string): string {
  const base = codeFrom(name) || spare;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base.slice(0, 36)}-${n}`;
  return id;
}

/** every row with its code, stored codes first so a new row never takes one that is in use */
function withCodes<R extends { id: string; fr: string }>(rows: R[], spare: string, reserved: string[] = []): R[] {
  const taken = new Set([...reserved, ...rows.map((r) => r.id).filter(Boolean)]);
  return rows.map((r) => {
    if (r.id) return r;
    const id = freeCode(r.fr, taken, spare);
    taken.add(id);
    return { ...r, id };
  });
}

const NAME = fr("Écrivez un nom en français.");
const TWICE = fr("Déjà dans la liste.");
const EXTRA = fr("Un montant en dirhams entiers, 0 ou plus.");

/** a row nobody filled in: left out, not refused */
const blankSize = (r: SizeRow) => !r.id && !r.fr.trim() && !r.price.trim();
const blankChoice = (r: ChoiceRow) => !r.id && !r.fr.trim() && !r.en.trim() && !r.delta.trim();
const blankGroup = (g: GroupRow) => !g.id && !g.fr.trim() && !g.en.trim() && g.values.every(blankChoice);

/** rows kept, each with the place it had on the page, so a message lands on the right line */
const kept = <R,>(rows: R[], blank: (r: R) => boolean) => rows.map((row, at) => ({ row, at })).filter((x) => !blank(x.row));

export function readSizes(rows: SizeRow[], fault: Fault): Variant[] {
  const list = kept(rows, blankSize);
  if (!list.length) fault("variants", fr("Ajoutez au moins une taille avec son prix."));
  const coded = withCodes(list.map((x) => x.row), "taille");
  const seen = new Set<string>();
  const priced = coded.some((r) => (readDirhams(r.price, null) ?? 0) > 0);
  return coded.map((r, i) => {
    const path = `variants.${list[i].at}`;
    const name = r.fr.trim(), price = readDirhams(r.price, null);
    if (!name) fault(`${path}.fr`, fr("Écrivez la taille, par exemple 60 × 90."));
    else if (seen.has(r.id)) fault(`${path}.fr`, TWICE);
    seen.add(r.id);
    // 0 on every size is a piece on quote (onQuote); 0 on one size only would sell it for nothing
    if (price === null || (!price && priced)) fault(`${path}.price`, fr("Un prix en dirhams entiers. Pour une pièce sur devis, 0 à toutes les tailles."));
    const dims = r.dimsFr.trim() || name;
    return { id: r.id, label: { fr: name, en: r.en.trim() || name }, price: price ?? 0, dims: { fr: dims, en: r.dimsEn.trim() || (r.dimsFr.trim() ? dims : r.en.trim() || name) } };
  });
}

function readChoices(rows: ChoiceRow[], list: string, spare: string, fault: Fault) {
  const some = kept(rows, blankChoice);
  const seen = new Set<string>();
  return withCodes(some.map((x) => x.row), spare).map((r, i) => {
    const path = `${list}.${some[i].at}`;
    const name = r.fr.trim(), delta = readDirhams(r.delta, 0);
    if (!name) fault(`${path}.fr`, NAME);
    else if (seen.has(r.id)) fault(`${path}.fr`, TWICE);
    seen.add(r.id);
    if (delta === null) fault(`${path}.delta`, EXTRA);
    return { row: r, label: { fr: name, en: r.en.trim() || name }, delta: delta ?? 0 };
  });
}

export function readFinishes(rows: ChoiceRow[], fault: Fault): Finish[] {
  return readChoices(rows, "finishes", "finition", fault).map(({ row, label, delta }) => ({
    id: row.id, label, swatch: row.swatch.trim() || NO_COLOUR, ...(delta ? { delta } : {}),
  }));
}

export function readGroups(rows: GroupRow[], fault: Fault): OptionGroup[] {
  const list = kept(rows, blankGroup);
  const faults: string[] = [];
  const note: Fault = (path, message) => { faults.push(path); fault(path, message); };
  // "size" and "finish" are the product's own: an option called "Size" gets size-2
  const groups = withCodes(list.map((x) => x.row), "option", ["size", "finish", "variant", "qty"]).map((g, i): OptionGroup => {
    const path = `options.${list[i].at}`;
    const name = g.fr.trim();
    if (!name) note(`${path}.fr`, NAME);
    const values = readChoices(g.values, `${path}.values`, "choix", note).map(({ row, label, delta }): OptionValue => ({
      id: row.id, label, ...(delta ? { delta } : {}), ...(row.swatch.trim() ? { swatch: row.swatch.trim() } : {}),
      ...(g.studio && row.studio !== undefined ? { studio: row.studio } : {}),
    }));
    if (values.length < 2) note(`${path}.values`, fr("Une option a au moins deux choix, par exemple « Sans » et « Avec »."));
    return { id: g.id, label: { fr: name, en: g.en.trim() || name }, values, ...(g.studio ? { studio: g.studio } : {}), ...(g.looks ? {} : { looks: false }) };
  });
  // the shop's own check has the last word: what the fields above did not catch is still refused
  if (!faults.length) {
    const errors = checkOptions({ options: groups });
    if (errors.length) fault("options", errors.join(" "));
  }
  return groups;
}

export const readMaterials = (rows: PairRow[]): Product["materials"] =>
  rows.filter((m) => m.fr.trim() || m.en.trim()).map((m) => ({ fr: m.fr.trim() || m.en.trim(), en: m.en.trim() || m.fr.trim() }));

/** each row's code as the save will give it, in the rows' order; "" for a row left blank, which is not saved */
function codeList<R extends { id: string; fr: string }>(rows: R[], blank: (r: R) => boolean, spare: string, reserved: string[] = []): string[] {
  const list = kept(rows, blank);
  const coded = withCodes(list.map((x) => x.row), spare, reserved);
  const out = rows.map(() => "");
  list.forEach((x, i) => { out[x.at] = coded[i].id; });
  return out;
}

/**
 * The codes the readers above will give each row, for the rules editor: a rule points at rows on the
 * page and is sent with their codes, so a new row's rule is right before the row has ever been saved.
 */
export function codesOf(v: { variants: SizeRow[]; finishes: ChoiceRow[]; options: GroupRow[] }) {
  return {
    sizes: codeList(v.variants, blankSize, "taille"),
    finishes: codeList(v.finishes, blankChoice, "finition"),
    options: codeList(v.options, blankGroup, "option", ["size", "finish", "variant", "qty"]).map((id, i) => ({ id, values: codeList(v.options[i].values, blankChoice, "choix") })),
  };
}

const blankRule = (r: RuleRow) => !r.fr.trim() && !r.en.trim() && [...r.when, ...r.not].every((p) => !p.k && !p.v);
const PICK = fr("Choisissez une valeur.");

/**
 * The rules as the shop keeps them, and for each one the row it came from (`at`), so a fault the
 * shop's own check finds later lands on its card. A card left blank is left out. What the pickers
 * cannot get wrong (a code this product does not have) is still the shop's `checkRules` to refuse.
 */
export function readRules(rows: RuleRow[], fault: Fault): { rules: OptionRule[]; at: number[] } {
  const list = kept(rows, blankRule);
  const rules = list.map(({ row: r, at }): OptionRule => {
    const path = `rules.${at}`;
    const ifs: Record<string, string> = {};
    const nots: Record<string, string[]> = {};
    for (const p of r.when) {
      if (!p.k && !p.v) continue;
      if (!p.k || !p.v) { fault(`${path}.when`, PICK); continue; }
      if (p.k in ifs) fault(`${path}.when`, fr("Un même choix ne peut être nommé qu’une fois dans « Si » : une règle s’applique à une seule valeur par choix."));
      else ifs[p.k] = p.v;
    }
    for (const p of r.not) {
      if (!p.k && !p.v) continue;
      if (!p.k || !p.v) { fault(`${path}.not`, PICK); continue; }
      if (p.k in ifs) fault(`${path}.not`, fr("Ce choix est déjà dans « Si » : il ne peut pas être aussi de l’autre côté."));
      else if (!(nots[p.k] ??= []).includes(p.v)) nots[p.k].push(p.v);
    }
    if (!Object.keys(ifs).length) fault(`${path}.when`, fr("Dites quand la règle s’applique."));
    if (!Object.keys(nots).length) fault(`${path}.not`, fr("Dites ce qui n’est alors pas possible."));
    const why = r.fr.trim();
    if (!why) fault(`${path}.fr`, fr("Écrivez la raison : le client la lit quand un choix est retiré."));
    return { if: ifs, not: nots, why: { fr: why, en: r.en.trim() || why } };
  });
  return { rules, at: list.map((x) => x.at) };
}

/**
 * The pictures as the shop keeps them, in the page's order: the first is the main one. Each fault
 * lands on its card ("images.2", "images.2.shows"). What a picture shows is judged against the
 * product's offer by `imageProblems`, once the rows can be read.
 */
export function readImages(rows: ImageRow[], name: string, fault: Fault): Img[] {
  return rows.map((r, i): Img => {
    const path = `images.${i}`;
    const src = r.src.trim();
    if (!/^(\/|https:\/\/)\S+$/.test(src)) fault(path, fr("L’adresse de la photo doit commencer par https:// ou /."));
    const shows: Record<string, string> = {};
    for (const p of r.shows) {
      if (!p.k && !p.v) continue;
      if (!p.k || !p.v) { fault(`${path}.shows`, PICK); continue; }
      if (p.k in shows) fault(`${path}.shows`, fr("Un même choix ne peut être nommé qu’une fois : une photo montre une seule valeur par choix."));
      else shows[p.k] = p.v;
    }
    if (r.source && !IMG_SOURCES.includes(r.source as ImgSource)) fault(path, fr("Origine inconnue (photo, standin, ai, render, ambiance)."));
    const alt = r.fr.trim() || name.trim();
    return {
      src, w: r.w > 0 ? r.w : 1200, h: r.h > 0 ? r.h : 1500, alt: { fr: alt, en: r.en.trim() || alt },
      ...(r.shot ? { shot: r.shot } : {}), ...(Object.keys(shows).length ? { shows } : {}),
      ...(r.source ? { source: r.source as ImgSource } : {}), ...(r.sha256 ? { sha256: r.sha256 } : {}),
      ...(r.bytes ? { bytes: r.bytes } : {}), ...(r.bg ? { bg: r.bg } : {}),
    };
  });
}
