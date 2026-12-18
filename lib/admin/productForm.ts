import { fr } from "@/lib/admin/i18n/core";
import { type CategoryId, type ConfigType, type Img, type OptionGroup, type Product, categoryIds, configTypes } from "@/lib/shop/catalog";
import { unseenInStudio } from "@/lib/shop/choices";
import { faultText, ruleFaults } from "@/lib/shop/rules";
import { IMG_SOURCES, checkImages, imgShows, showsToText, textToShows } from "@/lib/shop/images";
import { roomSlugs } from "@/lib/roomPages";
import { type ChoiceRow, type Fault, type GroupRow, type PairRow, type RuleRow, type SizeRow, finishRow, groupRow, readFinishes, readGroups, readMaterials, readRules, readSizes, ruleRow, sizeRows } from "./productRows";

/**
 * What the product page edits. Sizes, finishes, options and materials are rows of fields (CON-170).
 * Rules are sentences of picked choices. Pictures are still one line each, fields split by " | ", until their editor lands.
 */
export type ProductValues = {
  slug: string; name: string; category: string; kind_fr: string; kind_en: string; collection_fr: string; collection_en: string;
  description_fr: string; description_en: string; materials: PairRow[]; variants: SizeRow[]; finishes: ChoiceRow[]; options: GroupRow[]; rules: RuleRow[]; images: string;
  lead_min: string; lead_max: string; made_to_order: boolean; fragile: boolean; featured: boolean; active: boolean;
  rooms: string[]; position: string; config_type: string; config_query: string;
};

/**
 * The options of the product as edited that change the look but that its 3D view does not draw
 * (CON-169): a warning, never a refusal. Named options only, so a half-typed one says nothing yet;
 * empty with no 3D type.
 */
export function unseenOptions(v: Pick<ProductValues, "options" | "config_type">): OptionGroup[] {
  if (!configTypes.includes(v.config_type as ConfigType)) return [];
  const groups = readGroups(v.options, () => {}).filter((g) => g.label.fr.trim());
  return unseenInStudio({ config: { type: v.config_type as ConfigType, query: "" }, options: groups });
}

const split = (line: string) => line.split("|").map((x) => x.trim());
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * One picture as a line of the "Photos" field:
 * `src | w | h | alt FR | alt EN | shot | shows | source | sha256 | bytes | bg`, everything after alt EN optional.
 * shows is written `finish=oak, size=80x120`. An older line whose 7th field is a bare finish id still reads.
 */
export function imageToLine(i: Img): string {
  const shows = imgShows(i);
  return [i.src, i.w, i.h, i.alt.fr, i.alt.en, i.shot ?? "", showsToText(shows), i.source ?? "", i.sha256 ?? "", i.bytes ?? "", i.bg ?? ""]
    .join(" | ").replace(/( \|\s*)+$/, "");
}

/** the picture a line describes, or what is wrong with it (in French, for the form) */
export function lineToImage(line: string, name: string): Img | string {
  const [src, w, h, fr, en, shot, showsText, source, sha256, bytes, bg] = split(line);
  const shows = showsText && !showsText.includes("=") ? { finish: showsText } : textToShows(showsText ?? "");
  if (!shows) return `Photo ${src} : écrivez ce qu’elle montre comme « finish=chene, size=80x120 ».`;
  if (source && !IMG_SOURCES.includes(source as never)) return `Photo ${src} : origine « ${source} » inconnue (photo, standin, ai, render).`;
  return {
    src, w: Number(w) || 1200, h: Number(h) || 1500, alt: { fr: fr || name, en: en || fr || name },
    ...(shot ? { shot } : {}), ...(Object.keys(shows).length ? { shows } : {}),
    ...(source ? { source: source as Img["source"] } : {}), ...(sha256 ? { sha256 } : {}), ...(bytes ? { bytes: Number(bytes) } : {}), ...(bg ? { bg } : {}),
  };
}

export function toValues(p: Product, position = 100): ProductValues {
  return {
    slug: p.slug, name: p.name, category: p.category, kind_fr: p.kind.fr, kind_en: p.kind.en,
    collection_fr: p.collection?.fr ?? "", collection_en: p.collection?.en ?? "",
    description_fr: p.description.fr, description_en: p.description.en,
    materials: p.materials.map((m) => ({ fr: m.fr, en: m.en })),
    variants: sizeRows(p),
    finishes: (p.finishes ?? []).map(finishRow),
    options: (p.options ?? []).map(groupRow),
    rules: (p.rules ?? []).map(ruleRow),
    images: p.images.map(imageToLine).join("\n"),
    lead_min: String(p.leadDays[0]), lead_max: String(p.leadDays[1]),
    made_to_order: p.madeToOrder, fragile: !!p.fragile, featured: !!p.featured, active: p.active !== false,
    rooms: [...p.rooms], position: String(position), config_type: p.config?.type ?? "", config_query: p.config?.query ?? "",
  };
}

/** errors by field; a row's field is named by its place: "variants.2.price", "options.0.values.1.fr" */
export type Parsed = { ok: true; product: Product; position: number } | { ok: false; errors: Record<string, string> };

export function parseProduct(v: ProductValues): Parsed {
  const e: Record<string, string> = {};
  if (!/^[a-z0-9-]{2,80}$/.test(v.slug)) e.slug = fr("Minuscules, chiffres et tirets seulement (ex. miroir-arche-laiton).");
  if (!v.name.trim()) e.name = fr("Donnez un nom à la pièce.");
  if (!categoryIds.includes(v.category as CategoryId)) e.category = fr("Choisissez une famille.");
  if (!v.kind_fr.trim() || !v.kind_en.trim()) e.kind_fr = fr("Le type, en français et en anglais.");
  if (!v.description_fr.trim() || !v.description_en.trim()) e.description_fr = fr("La description, en français et en anglais.");

  const fault: Fault = (path, message) => { e[path] ??= message; };
  const variants = readSizes(v.variants, fault);
  const finishes = readFinishes(v.finishes, fault);
  const options = readGroups(v.options, fault);
  // rules and pictures name these rows: while one is wrong, what they say cannot be judged
  const rowsOk = !Object.keys(e).some((k) => /^(variants|finishes|options)/.test(k));

  // ADR 0014: which options go together, checked against this product's own sizes, finishes and options
  const ruleFault: Fault = (path, message) => { fault(path, message); rulesOk = false; };
  let rulesOk = true;
  const { rules, at } = readRules(v.rules ?? [], ruleFault);
  if (rowsOk && rulesOk) {
    // a fault of one rule goes on its card, one of the whole set under the list
    for (const f of ruleFaults({ variants, finishes, options, rules })) {
      const path = f.rule === undefined ? "rules" : `rules.${at[f.rule]}`;
      e[path] = e[path] ? `${e[path]} ${faultText(f)}` : faultText(f);
    }
  }

  const read = lines(v.images).map((l) => lineToImage(l, v.name));
  const images = read.filter((i): i is Img => typeof i !== "string");
  const bad = read.find((i): i is string => typeof i === "string");
  if (bad) e.images = bad;
  else if (!images.length || images.some((i) => !/^(\/|https:\/\/)/.test(i.src))) e.images = fr("Au moins une photo (téléversez-la ou collez son adresse).");
  else if (rowsOk) {
    // ADR 0013: every picture names only choices this product offers, once per shot
    const problems = checkImages({ variants, finishes, options, images });
    if (problems.length) e.images = problems.join(" ");
  }

  const materials = readMaterials(v.materials);
  const lead: [number, number] = [Number(v.lead_min), Number(v.lead_max)];
  if (!(lead[0] >= 0 && lead[1] >= lead[0] && lead[1] < 120)) e.lead_min = fr("Délai en jours ouvrés : minimum puis maximum.");
  const rooms = v.rooms.filter((r) => roomSlugs.includes(r as never)) as Product["rooms"];
  const config: Product["config"] = v.config_type && configTypes.includes(v.config_type as ConfigType) ? { type: v.config_type as ConfigType, query: v.config_query.trim() } : undefined;

  if (Object.keys(e).length) return { ok: false, errors: e };
  return {
    ok: true,
    position: Number(v.position) || 100,
    product: {
      slug: v.slug, category: v.category as CategoryId, name: v.name.trim(), kind: { fr: v.kind_fr.trim(), en: v.kind_en.trim() },
      ...(v.collection_fr.trim() ? { collection: { fr: v.collection_fr.trim(), en: v.collection_en.trim() || v.collection_fr.trim() } } : {}),
      variants, ...(finishes.length ? { finishes } : {}), ...(options.length ? { options } : {}), ...(rules.length ? { rules } : {}), images, description: { fr: v.description_fr.trim(), en: v.description_en.trim() },
      materials, leadDays: lead, madeToOrder: v.made_to_order, ...(config ? { config } : {}), rooms,
      featured: v.featured, fragile: v.fragile, active: v.active,
    },
  };
}
