import { fr } from "@/lib/admin/i18n/core";
import { type CategoryId, type ConfigType, type Img, type OptionGroup, type Product, categoryIds, configTypes } from "@/lib/shop/catalog";
import { checkOptions, unseenInStudio } from "@/lib/shop/choices";
import { checkRules, rulesToText, textToRules } from "@/lib/shop/rules";
import { IMG_SOURCES, checkImages, imgShows, showsToText, textToShows } from "@/lib/shop/images";
import { roomSlugs } from "@/lib/roomPages";

/**
 * Option groups as text (CON-156). A group starts with a "#" line, its values follow:
 *   # led | Éclairage | Lighting | k        (id | label FR | label EN | studio parameter, optional | "invisible", optional)
 * "invisible" says the choice does not show in a picture (an anti-fog film): no picture is asked for
 * each of its values (lib/shop/coverage.ts). With no studio parameter, write "-" in its place.
 *   warm | Chaud | Warm | 0 | #f3c27a | -   (id | label FR | label EN | supplement in DH | colour, optional | studio value, optional; "-" leaves it out)
 */
export function optionsToText(groups: OptionGroup[] = []): string {
  return groups.map((g) => [
    ["#", [g.id, g.label.fr, g.label.en, ...(g.looks === false ? [g.studio ?? "-", "invisible"] : g.studio ? [g.studio] : [])].join(" | ")].join(" "),
    ...g.values.map((v) => [v.id, v.label.fr, v.label.en, v.delta ?? 0, v.swatch ?? "", v.studio === null ? "-" : v.studio ?? ""].join(" | ").replace(/( \| )+$/, "")),
  ].join("\n")).join("\n\n");
}

/** the text back into groups; a value line before any "#" line is an error */
export function textToOptions(text: string): { groups: OptionGroup[]; error?: string } {
  const groups: OptionGroup[] = [];
  for (const raw of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (raw.startsWith("#")) {
      const [id, fr, en, studio, seen] = raw.slice(1).split("|").map((x) => x.trim());
      if (seen && seen !== "invisible") return { groups, error: `Option « ${id} » : la 5e case est « invisible » ou rien, pas « ${seen} ».` };
      groups.push({ id, label: { fr: fr ?? "", en: en || fr || "" }, values: [], ...(studio && studio !== "-" ? { studio } : {}), ...(seen ? { looks: false } : {}) });
      continue;
    }
    const g = groups.at(-1);
    if (!g) return { groups, error: "Commencez chaque option par une ligne « # id | libellé FR | libellé EN »." };
    const [id, fr, en, delta, swatch, studio] = raw.split("|").map((x) => x.trim());
    const d = delta ? Number(delta) : 0;
    g.values.push({
      id, label: { fr: fr ?? "", en: en || fr || "" }, ...(d ? { delta: d } : {}), ...(swatch ? { swatch } : {}),
      ...(studio === "-" ? { studio: null } : studio ? { studio } : {}),
    });
  }
  const errors = checkOptions({ options: groups });
  return errors.length ? { groups, error: errors.join(" ") } : { groups };
}

/**
 * The looking options of the form's product that its 3D view does not draw (CON-169): shown as a
 * warning once the product is saved, never a refusal. Empty with no 3D type or unreadable options.
 */
export function unseenOptions(v: Pick<ProductValues, "options" | "config_type">): OptionGroup[] {
  if (!configTypes.includes(v.config_type as ConfigType)) return [];
  const { groups, error } = textToOptions(v.options);
  return error ? [] : unseenInStudio({ config: { type: v.config_type as ConfigType, query: "" }, options: groups });
}

/**
 * The product form keeps lists as one line per item, fields split by " | ",
 * so the team edits a product in plain text fields on a phone.
 */
export type ProductValues = {
  slug: string; name: string; category: string; kind_fr: string; kind_en: string; collection_fr: string; collection_en: string;
  description_fr: string; description_en: string; materials: string; variants: string; finishes: string; options: string; rules: string; images: string;
  lead_min: string; lead_max: string; made_to_order: boolean; fragile: boolean; featured: boolean; active: boolean;
  rooms: string[]; position: string; config_type: string; config_query: string;
};

const split = (line: string) => line.split("|").map((x) => x.trim());
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * One picture as a line of the "Photos" field:
 * `src | w | h | alt FR | alt EN | shot | shows | source | sha256 | bytes`, everything after alt EN optional.
 * shows is written `finish=oak, size=80x120`. An older line whose 7th field is a bare finish id still reads.
 */
export function imageToLine(i: Img): string {
  const shows = imgShows(i);
  return [i.src, i.w, i.h, i.alt.fr, i.alt.en, i.shot ?? "", showsToText(shows), i.source ?? "", i.sha256 ?? "", i.bytes ?? ""]
    .join(" | ").replace(/( \|\s*)+$/, "");
}

/** the picture a line describes, or what is wrong with it (in French, for the form) */
export function lineToImage(line: string, name: string): Img | string {
  const [src, w, h, fr, en, shot, showsText, source, sha256, bytes] = split(line);
  const shows = showsText && !showsText.includes("=") ? { finish: showsText } : textToShows(showsText ?? "");
  if (!shows) return `Photo ${src} : écrivez ce qu’elle montre comme « finish=chene, size=80x120 ».`;
  if (source && !IMG_SOURCES.includes(source as never)) return `Photo ${src} : origine « ${source} » inconnue (photo, standin, ai, render).`;
  return {
    src, w: Number(w) || 1200, h: Number(h) || 1500, alt: { fr: fr || name, en: en || fr || name },
    ...(shot ? { shot } : {}), ...(Object.keys(shows).length ? { shows } : {}),
    ...(source ? { source: source as Img["source"] } : {}), ...(sha256 ? { sha256 } : {}), ...(bytes ? { bytes: Number(bytes) } : {}),
  };
}

export function toValues(p: Product, position = 100): ProductValues {
  return {
    slug: p.slug, name: p.name, category: p.category, kind_fr: p.kind.fr, kind_en: p.kind.en,
    collection_fr: p.collection?.fr ?? "", collection_en: p.collection?.en ?? "",
    description_fr: p.description.fr, description_en: p.description.en,
    materials: p.materials.map((m) => `${m.fr} | ${m.en}`).join("\n"),
    variants: p.variants.map((v) => `${v.id} | ${v.label.fr} | ${v.label.en} | ${v.price} | ${v.dims.fr} | ${v.dims.en}`).join("\n"),
    finishes: (p.finishes ?? []).map((f) => `${f.id} | ${f.label.fr} | ${f.label.en} | ${f.swatch} | ${f.delta ?? 0}`).join("\n"),
    options: optionsToText(p.options),
    rules: rulesToText(p.rules),
    images: p.images.map(imageToLine).join("\n"),
    lead_min: String(p.leadDays[0]), lead_max: String(p.leadDays[1]),
    made_to_order: p.madeToOrder, fragile: !!p.fragile, featured: !!p.featured, active: p.active !== false,
    rooms: [...p.rooms], position: String(position), config_type: p.config?.type ?? "", config_query: p.config?.query ?? "",
  };
}

export type Parsed = { ok: true; product: Product; position: number } | { ok: false; errors: Record<string, string> };

export function parseProduct(v: ProductValues): Parsed {
  const e: Record<string, string> = {};
  if (!/^[a-z0-9-]{2,80}$/.test(v.slug)) e.slug = fr("Minuscules, chiffres et tirets seulement (ex. miroir-arche-laiton).");
  if (!v.name.trim()) e.name = fr("Donnez un nom à la pièce.");
  if (!categoryIds.includes(v.category as CategoryId)) e.category = fr("Choisissez une famille.");
  if (!v.kind_fr.trim() || !v.kind_en.trim()) e.kind_fr = fr("Le type, en français et en anglais.");
  if (!v.description_fr.trim() || !v.description_en.trim()) e.description_fr = fr("La description, en français et en anglais.");

  const variants = lines(v.variants).map(split).map(([id, fr, en, price, dfr, den]) => ({
    id, label: { fr: fr ?? "", en: en || fr || "" }, price: Number(price), dims: { fr: dfr || fr || "", en: den || dfr || en || "" },
  }));
  if (!variants.length || variants.some((x) => !x.id || !x.label.fr || !Number.isFinite(x.price) || x.price <= 0)) e.variants = fr("Au moins une taille : id | libellé FR | libellé EN | prix | dimensions FR | dimensions EN.");

  const finishes = lines(v.finishes).map(split).map(([id, fr, en, swatch, delta]) => ({ id, label: { fr: fr ?? "", en: en || fr || "" }, swatch: swatch || "#cccccc", delta: Number(delta) || 0 }));
  if (finishes.some((f) => !f.id || !f.label.fr)) e.finishes = fr("Chaque finition : id | libellé FR | libellé EN | couleur | supplément.");

  const options = textToOptions(v.options);
  if (options.error) e.options = options.error;

  // ADR 0014: which options go together, checked against this product's own sizes, finishes and options
  const rules = textToRules(v.rules ?? "");
  if (rules.error) e.rules = rules.error;
  else if (!e.variants && !e.finishes && !options.error) {
    const problems = checkRules({ variants, finishes, options: options.groups, rules: rules.rules });
    if (problems.length) e.rules = problems.join(" ");
  }

  const read = lines(v.images).map((l) => lineToImage(l, v.name));
  const images = read.filter((i): i is Img => typeof i !== "string");
  const bad = read.find((i): i is string => typeof i === "string");
  if (bad) e.images = bad;
  else if (!images.length || images.some((i) => !/^(\/|https:\/\/)/.test(i.src))) e.images = fr("Au moins une photo (téléversez-la ou collez son adresse).");
  else {
    // ADR 0013: every picture names only choices this product offers, once per shot
    const problems = checkImages({ variants, finishes, options: options.groups, images });
    if (problems.length) e.images = problems.join(" ");
  }

  const materials = lines(v.materials).map(split).map(([fr, en]) => ({ fr, en: en || fr }));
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
      variants, ...(finishes.length ? { finishes } : {}), ...(options.groups.length ? { options: options.groups } : {}), ...(rules.rules.length ? { rules: rules.rules } : {}), images, description: { fr: v.description_fr.trim(), en: v.description_en.trim() },
      materials, leadDays: lead, madeToOrder: v.made_to_order, ...(config ? { config } : {}), rooms,
      featured: v.featured, fragile: v.fragile, active: v.active,
    },
  };
}

export function formToValues(f: FormData): ProductValues {
  const s = (k: string) => String(f.get(k) ?? "");
  return {
    slug: s("slug").trim().toLowerCase(), name: s("name"), category: s("category"), kind_fr: s("kind_fr"), kind_en: s("kind_en"),
    collection_fr: s("collection_fr"), collection_en: s("collection_en"), description_fr: s("description_fr"), description_en: s("description_en"),
    materials: s("materials"), variants: s("variants"), finishes: s("finishes"), options: s("options"), rules: s("rules"), images: s("images"), lead_min: s("lead_min"), lead_max: s("lead_max"),
    made_to_order: f.get("made_to_order") === "on", fragile: f.get("fragile") === "on", featured: f.get("featured") === "on", active: f.get("active") === "on",
    rooms: f.getAll("rooms").map(String), position: s("position"), config_type: s("config_type"), config_query: s("config_query"),
  };
}
