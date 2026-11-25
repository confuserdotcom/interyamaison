import { type CategoryId, type ConfigType, type Img, type Product, categoryIds, configTypes } from "@/lib/shop/catalog";
import { roomSlugs } from "@/lib/roomPages";

/**
 * The product form keeps lists as one line per item, fields split by " | ",
 * so the team edits a product in plain text fields on a phone.
 */
export type ProductValues = {
  slug: string; name: string; category: string; kind_fr: string; kind_en: string; collection_fr: string; collection_en: string;
  description_fr: string; description_en: string; materials: string; variants: string; finishes: string; images: string;
  lead_min: string; lead_max: string; made_to_order: boolean; fragile: boolean; featured: boolean; active: boolean;
  rooms: string[]; position: string; config_type: string; config_query: string;
};

const split = (line: string) => line.split("|").map((x) => x.trim());
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

export function toValues(p: Product, position = 100): ProductValues {
  return {
    slug: p.slug, name: p.name, category: p.category, kind_fr: p.kind.fr, kind_en: p.kind.en,
    collection_fr: p.collection?.fr ?? "", collection_en: p.collection?.en ?? "",
    description_fr: p.description.fr, description_en: p.description.en,
    materials: p.materials.map((m) => `${m.fr} | ${m.en}`).join("\n"),
    variants: p.variants.map((v) => `${v.id} | ${v.label.fr} | ${v.label.en} | ${v.price} | ${v.dims.fr} | ${v.dims.en}`).join("\n"),
    finishes: (p.finishes ?? []).map((f) => `${f.id} | ${f.label.fr} | ${f.label.en} | ${f.swatch} | ${f.delta ?? 0}`).join("\n"),
    // src | w | h | alt FR | alt EN | shot | finish (the last two optional, kept on save)
    images: p.images.map((i) => [i.src, i.w, i.h, i.alt.fr, i.alt.en, ...(i.shot || i.finish ? [i.shot ?? "", i.finish ?? ""] : [])].join(" | ").replace(/( \| )+$/, "")).join("\n"),
    lead_min: String(p.leadDays[0]), lead_max: String(p.leadDays[1]),
    made_to_order: p.madeToOrder, fragile: !!p.fragile, featured: !!p.featured, active: p.active !== false,
    rooms: [...p.rooms], position: String(position), config_type: p.config?.type ?? "", config_query: p.config?.query ?? "",
  };
}

export type Parsed = { ok: true; product: Product; position: number } | { ok: false; errors: Record<string, string> };

export function parseProduct(v: ProductValues): Parsed {
  const e: Record<string, string> = {};
  if (!/^[a-z0-9-]{2,80}$/.test(v.slug)) e.slug = "Minuscules, chiffres et tirets seulement (ex. miroir-arche-laiton).";
  if (!v.name.trim()) e.name = "Donnez un nom à la pièce.";
  if (!categoryIds.includes(v.category as CategoryId)) e.category = "Choisissez une famille.";
  if (!v.kind_fr.trim() || !v.kind_en.trim()) e.kind_fr = "Le type, en français et en anglais.";
  if (!v.description_fr.trim() || !v.description_en.trim()) e.description_fr = "La description, en français et en anglais.";

  const variants = lines(v.variants).map(split).map(([id, fr, en, price, dfr, den]) => ({
    id, label: { fr: fr ?? "", en: en || fr || "" }, price: Number(price), dims: { fr: dfr || fr || "", en: den || dfr || en || "" },
  }));
  if (!variants.length || variants.some((x) => !x.id || !x.label.fr || !Number.isFinite(x.price) || x.price <= 0)) e.variants = "Au moins une taille : id | libellé FR | libellé EN | prix | dimensions FR | dimensions EN.";

  const finishes = lines(v.finishes).map(split).map(([id, fr, en, swatch, delta]) => ({ id, label: { fr: fr ?? "", en: en || fr || "" }, swatch: swatch || "#cccccc", delta: Number(delta) || 0 }));
  if (finishes.some((f) => !f.id || !f.label.fr)) e.finishes = "Chaque finition : id | libellé FR | libellé EN | couleur | supplément.";

  const images: Img[] = lines(v.images).map(split).map(([src, w, h, fr, en, shot, finish]) => ({
    src, w: Number(w) || 1200, h: Number(h) || 1500, alt: { fr: fr || v.name, en: en || fr || v.name },
    ...(shot ? { shot } : {}), ...(finish ? { finish } : {}),
  }));
  if (!images.length || images.some((i) => !/^(\/|https:\/\/)/.test(i.src))) e.images = "Au moins une photo (téléversez-la ou collez son adresse).";

  const materials = lines(v.materials).map(split).map(([fr, en]) => ({ fr, en: en || fr }));
  const lead: [number, number] = [Number(v.lead_min), Number(v.lead_max)];
  if (!(lead[0] >= 0 && lead[1] >= lead[0] && lead[1] < 120)) e.lead_min = "Délai en jours ouvrés : minimum puis maximum.";
  const rooms = v.rooms.filter((r) => roomSlugs.includes(r as never)) as Product["rooms"];
  const config: Product["config"] = v.config_type && configTypes.includes(v.config_type as ConfigType) ? { type: v.config_type as ConfigType, query: v.config_query.trim() } : undefined;

  if (Object.keys(e).length) return { ok: false, errors: e };
  return {
    ok: true,
    position: Number(v.position) || 100,
    product: {
      slug: v.slug, category: v.category as CategoryId, name: v.name.trim(), kind: { fr: v.kind_fr.trim(), en: v.kind_en.trim() },
      ...(v.collection_fr.trim() ? { collection: { fr: v.collection_fr.trim(), en: v.collection_en.trim() || v.collection_fr.trim() } } : {}),
      variants, ...(finishes.length ? { finishes } : {}), images, description: { fr: v.description_fr.trim(), en: v.description_en.trim() },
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
    materials: s("materials"), variants: s("variants"), finishes: s("finishes"), images: s("images"), lead_min: s("lead_min"), lead_max: s("lead_max"),
    made_to_order: f.get("made_to_order") === "on", fragile: f.get("fragile") === "on", featured: f.get("featured") === "on", active: f.get("active") === "on",
    rooms: f.getAll("rooms").map(String), position: s("position"), config_type: s("config_type"), config_query: s("config_query"),
  };
}
