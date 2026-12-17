import { type CategoryId, CATEGORIES, type Finish, type OptionGroup, type Product, type Variant, categoryIds } from "@/lib/shop/catalog";
import { roomSlugs } from "@/lib/roomPages";
import { readRule } from "@/lib/shop/rules";
import { unseenInStudio } from "@/lib/shop/choices";
import { parseProduct, toValues } from "./productForm";

/**
 * The catalogue as spreadsheets (CON-154): products, sizes, choices, and rules (which
 * options do not go together, ADR 0014). A person who
 * never opens the code fills them in Google Sheets or Excel; `npm run catalogue:check`
 * reads them back, checks them with the same rules as the admin form, and says in plain
 * words what would change. Guide: catalogue/README.md.
 *
 * The sheets hold what a person decides (names, texts, sizes, prices, choices). Pictures,
 * pictures waiting for approval, the 3D studio preset, the studio parameters of a
 * choice and whether a choice shows in pictures (`looks`) are not in them: those are kept
 * from the product as it is.
 */

export type Sheet = string[][];
/** rules is optional: without the file, each product keeps the rules it has */
export type Sheets = { products: Sheet; sizes: Sheet; choices: Sheet; rules?: Sheet };

export const HEADERS = {
  products: ["id", "family", "name", "kind (fr)", "kind (en)", "collection (fr)", "collection (en)", "description (fr)", "description (en)", "materials (fr)", "materials (en)", "days min", "days max", "made to order", "fragile", "featured", "on sale", "rooms"],
  sizes: ["product", "size (fr)", "size (en)", "price (DH)", "details (fr)", "details (en)", "size code"],
  choices: ["product", "choice (fr)", "choice (en)", "option (fr)", "option (en)", "extra (DH)", "colour", "choice code", "option code"],
  rules: ["product", "when", "not possible", "reason (fr)", "reason (en)"],
} as const;

/** the choice whose code is this one is the product's main finish (frame, colour, LED tone...): it shows a colour dot */
export const FINISH = "finish";
const FINISH_LABEL = { fr: "Finition", en: "Finish" };
const CODE = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** a colour code, or a CSS gradient for a many-colour option (the neon RGB tube) */
const COLOUR = /^(#[0-9a-f]{6}|(conic|linear|radial)-gradient\([#0-9a-z ,.%-]+\))$/i;

// ---------------------------------------------------------------- CSV

/** reads CSV text as Excel, Numbers or Google Sheets write it: comma, semicolon or tab, quotes, line breaks in cells */
export function readCsv(text: string): Sheet {
  const t = text.replace(/^﻿/, "");
  const first = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: Sheet = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** CSV text with a byte-order mark, so Excel reads the accents */
export function writeCsv(sheet: Sheet): string {
  const cell = (s: string) => (/[",\n\r]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return "﻿" + sheet.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

// ---------------------------------------------------------------- products to sheets

const yes = (b: boolean) => (b ? "yes" : "no");

/** the sheets of a list of products, in their order */
export function productsToSheets(products: Product[]): Required<Sheets> {
  const out: Required<Sheets> = { products: [[...HEADERS.products]], sizes: [[...HEADERS.sizes]], choices: [[...HEADERS.choices]], rules: [[...HEADERS.rules]] };
  const pairs = (m: Record<string, string | string[]>) => Object.entries(m).flatMap(([k, vs]) => [vs].flat().map((v) => `${k}=${v}`)).join(", ");
  for (const p of products) {
    out.products.push([
      p.slug, p.category, p.name, p.kind.fr, p.kind.en, p.collection?.fr ?? "", p.collection?.en ?? "", p.description.fr, p.description.en,
      p.materials.map((m) => m.fr).join("\n"), p.materials.map((m) => m.en).join("\n"),
      String(p.leadDays[0]), String(p.leadDays[1]), yes(p.madeToOrder), yes(!!p.fragile), yes(!!p.featured), yes(p.active !== false), p.rooms.join(", "),
    ]);
    for (const v of p.variants) out.sizes.push([p.slug, v.label.fr, v.label.en, String(v.price), v.dims.fr, v.dims.en, v.id]);
    for (const f of p.finishes ?? []) out.choices.push([p.slug, FINISH_LABEL.fr, FINISH_LABEL.en, f.label.fr, f.label.en, String(f.delta ?? 0), f.swatch, FINISH, f.id]);
    for (const g of p.options ?? [])
      for (const v of g.values) out.choices.push([p.slug, g.label.fr, g.label.en, v.label.fr, v.label.en, String(v.delta ?? 0), v.swatch ?? "", g.id, v.id]);
    for (const r of p.rules ?? []) out.rules.push([p.slug, pairs(r.if), pairs(r.not), r.why.fr, r.why.en]);
  }
  return out;
}

// ---------------------------------------------------------------- sheets to products

/** a short code from a name: "60 × 90 cm" is 60x90, "Laiton brossé" is laiton-brosse */
export function codeFrom(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/(\d)\s*[x×]\s*(?=\d)/g, "$1x").replace(/ø/g, " ").replace(/\bcm\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 40).replace(/-+$/, "");
}

/** a whole number of dirhams: "1 890", "1890 DH" and "1890 MAD" read as 1890; blank is `blank` */
export function readDirhams(s: string, blank: number | null): number | null {
  const t = s.replace(/[\s  ]/g, "").replace(/(dh|mad|dhs)$/i, "");
  if (t === "") return blank;
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** yes or no, in English or French; blank is `blank` */
export function readYes(s: string, blank: boolean): boolean | null {
  const t = s.trim().toLowerCase();
  if (t === "") return blank;
  if (["yes", "y", "oui", "o", "true", "1", "x"].includes(t)) return true;
  if (["no", "n", "non", "false", "0"].includes(t)) return false;
  return null;
}

type Row = Record<string, string>;

/** the rows of a sheet as header-to-cell maps, with each row's line number in the file (the header is line 1) */
function rowsOf(sheet: Sheet, file: keyof typeof HEADERS, problems: string[]): { line: number; cell: Row }[] {
  const [head = [], ...rest] = sheet;
  // column names match whatever their case; each cell is then found by the name in HEADERS
  const keys = head.map((h) => HEADERS[file].find((x) => x.toLowerCase() === h.trim().toLowerCase()) ?? "");
  const missing = HEADERS[file].filter((h) => !keys.includes(h));
  if (missing.length) {
    problems.push(`${file}.csv: missing column${missing.length > 1 ? "s" : ""} ${missing.map((m) => `"${m}"`).join(", ")}. The first row must hold the column names.`);
    return [];
  }
  return rest.map((r, i) => ({ line: i + 2, cell: Object.fromEntries(keys.map((k, j) => [k, (r[j] ?? "").trim()])) }));
}

const FAMILIES = new Map<string, CategoryId>(CATEGORIES.flatMap((c) => [[c.id, c.id], [c.name.fr.toLowerCase(), c.id], [c.name.en.toLowerCase(), c.id]]));

export type SheetResult = { products: { product: Product; position: number; isNew: boolean; hidden: boolean }[]; problems: string[]; warnings: string[] };

/**
 * The products the sheets describe, each merged over the product as it is now (`current`,
 * by id), and every problem found, in plain words with the file and line. A product the
 * sheets do not name is not touched; nothing is ever deleted. `warnings` are said but stop
 * nothing: an option the 3D view does not draw (CON-169).
 */
export function sheetsToProducts(sheets: Sheets, current: Product[]): SheetResult {
  const problems: string[] = [];
  const warnings: string[] = [];
  const at = (file: string, line: number, msg: string) => problems.push(`${file}.csv line ${line}: ${msg}`);
  const now = new Map(current.map((p) => [p.slug, p]));

  // products
  const built: { p: Product; line: number }[] = [];
  for (const { line, cell } of rowsOf(sheets.products, "products", problems)) {
    const name = cell["name"];
    if (!name) { at("products", line, "the product needs a name."); continue; }
    const slug = cell["id"] || codeFrom(name);
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) { at("products", line, `id "${slug}": use lowercase letters, numbers and dashes only (or leave it blank).`); continue; }
    if (built.some((b) => b.p.slug === slug)) { at("products", line, `id "${slug}" is already used on an earlier line.`); continue; }
    const family = FAMILIES.get(cell["family"].toLowerCase());
    if (!family) at("products", line, `family "${cell["family"]}": use one of ${categoryIds.join(", ")}.`);
    const pair = (k: string, what: string, required = true) => {
      const fr = cell[`${k} (fr)`], en = cell[`${k} (en)`];
      if (required && (!fr || !en)) at("products", line, `${what} is needed in French and in English.`);
      if (!required && !!fr !== !!en) at("products", line, `${what}: fill both French and English, or neither.`);
      return { fr, en };
    };
    const kind = pair("kind", "the kind (what it is)");
    const collection = pair("collection", "the collection", false);
    const description = pair("description", "the description");
    const mFr = cell["materials (fr)"].split("\n").map((s) => s.trim()).filter(Boolean);
    const mEn = cell["materials (en)"].split("\n").map((s) => s.trim()).filter(Boolean);
    if (mFr.length !== mEn.length) at("products", line, `materials: ${mFr.length} line(s) in French but ${mEn.length} in English; put one material per line in the cell, the same number in both.`);
    const lead = [Number(cell["days min"]), Number(cell["days max"])] as [number, number];
    if (!lead.every((d) => Number.isInteger(d) && d > 0) || lead[0] > lead[1]) at("products", line, `days: whole numbers of working days, min no more than max (now "${cell["days min"]}" and "${cell["days max"]}").`);
    const flag = (k: string, blank: boolean) => {
      const v = readYes(cell[k], blank);
      if (v === null) at("products", line, `${k}: write yes or no (now "${cell[k]}").`);
      return !!v;
    };
    const rooms = cell["rooms"].split(/[\s,;]+/).filter(Boolean);
    const badRoom = rooms.find((r) => !(roomSlugs as readonly string[]).includes(r));
    if (badRoom) at("products", line, `room "${badRoom}": use ${roomSlugs.join(", ")}.`);
    const old = now.get(slug);
    const p: Product = {
      ...(old ?? { images: [] }),
      slug, category: family ?? "miroirs", name, kind, description, materials: mFr.map((fr, i) => ({ fr, en: mEn[i] ?? fr })), leadDays: lead,
      madeToOrder: flag("made to order", true), rooms: rooms as Product["rooms"], variants: [],
    };
    // optional fields are written only when they say something, as in the code's test data
    for (const k of ["collection", "fragile", "featured", "active", "finishes", "options"] as const) delete p[k];
    if (collection.fr) p.collection = collection;
    if (flag("fragile", false)) p.fragile = true;
    if (flag("featured", false)) p.featured = true;
    if (!flag("on sale", true)) p.active = false;
    built.push({ p, line });
  }

  /** the product a sizes or choices row belongs to: by id, or by name when only one has it; blank is the row above's */
  const owner = (file: string) => {
    let last: Product | undefined;
    return (line: number, ref: string) => {
      if (!ref) {
        if (!last) at(file, line, "which product? The product column is blank and there is no row above.");
        return last;
      }
      const byId = built.find((b) => b.p.slug === ref)?.p;
      const byName = built.filter((b) => b.p.name.toLowerCase() === ref.toLowerCase());
      last = byId ?? (byName.length === 1 ? byName[0].p : undefined);
      if (!last) at(file, line, byName.length > 1 ? `"${ref}": several products have this name, write its id.` : `product "${ref}" is not in products.csv.`);
      return last;
    };
  };

  // sizes
  const sizeOf = owner("sizes");
  for (const { line, cell } of rowsOf(sheets.sizes, "sizes", problems)) {
    const p = sizeOf(line, cell["product"]);
    if (!p) continue;
    const label = { fr: cell["size (fr)"], en: cell["size (en)"] };
    if (!label.fr || !label.en) { at("sizes", line, "the size is needed in French and in English."); continue; }
    const price = readDirhams(cell["price (DH)"], null);
    if (price === null || price <= 0) { at("sizes", line, `price: a whole number of dirhams, like 1890 (now "${cell["price (DH)"]}").`); continue; }
    const id = cell["size code"] || codeFrom(label.en);
    if (!CODE.test(id)) { at("sizes", line, `size code "${id}": lowercase letters, numbers and dashes.`); continue; }
    if (p.variants.some((v) => v.id === id)) { at("sizes", line, `${p.name} already has a size with code "${id}"; give this one another size code.`); continue; }
    const dims = { fr: cell["details (fr)"] || label.fr, en: cell["details (en)"] || cell["details (fr)"] || label.en };
    p.variants.push({ id, label, price, dims } satisfies Variant);
  }

  // choices
  const choiceOf = owner("choices");
  let lastGroup: { slug: string; fr: string; en: string; code: string } | null = null;
  for (const { line, cell } of rowsOf(sheets.choices, "choices", problems)) {
    const p = choiceOf(line, cell["product"]);
    if (!p) continue;
    const above = lastGroup?.slug === p.slug && !cell["choice (fr)"] && !cell["choice (en)"] && !cell["choice code"] ? lastGroup : null;
    const gFr: string = above ? above.fr : cell["choice (fr)"], gEn: string = above ? above.en : cell["choice (en)"];
    const gCode: string = above ? above.code : cell["choice code"] || codeFrom(gEn);
    lastGroup = { slug: p.slug, fr: gFr, en: gEn, code: gCode };
    const label = { fr: cell["option (fr)"], en: cell["option (en)"] };
    if (!label.fr || !label.en) { at("choices", line, "the option is needed in French and in English."); continue; }
    if (gCode !== FINISH && (!gFr || !gEn)) { at("choices", line, "the choice (what the client picks, like \"Cadre\" / \"Frame\") is needed in French and in English."); continue; }
    if (!CODE.test(gCode)) { at("choices", line, `choice code "${gCode}": lowercase letters, numbers and dashes.`); continue; }
    const delta = readDirhams(cell["extra (DH)"], 0);
    if (delta === null) { at("choices", line, `extra: a whole number of dirhams, 0 or more (now "${cell["extra (DH)"]}").`); continue; }
    const id = cell["option code"] || codeFrom(label.en);
    const colour = cell["colour"];
    if (colour && !COLOUR.test(colour)) { at("choices", line, `colour "${colour}": a colour code like #a8865a (any colour picker gives one).`); continue; }
    if (gCode === FINISH) {
      if (!colour) { at("choices", line, "a finish needs a colour, like #a8865a, for the dot the client clicks."); continue; }
      p.finishes ??= [];
      if (p.finishes.some((f) => f.id === id)) { at("choices", line, `${p.name}: two finishes with code "${id}".`); continue; }
      const f: Finish = { id, label, swatch: colour };
      if (delta) f.delta = delta;
      p.finishes.push(f);
      continue;
    }
    p.options ??= [];
    let g = p.options.find((x) => x.id === gCode);
    if (!g) {
      const was = now.get(p.slug)?.options?.find((x) => x.id === gCode);
      g = { id: gCode, label: { fr: gFr, en: gEn }, values: [], ...(was?.studio ? { studio: was.studio } : {}), ...(was?.looks === false ? { looks: false } : {}) } satisfies OptionGroup;
      p.options.push(g);
    }
    if (g.values.some((v) => v.id === id)) { at("choices", line, `${p.name}, ${gEn}: two options with code "${id}".`); continue; }
    const wasValue = now.get(p.slug)?.options?.find((x) => x.id === gCode)?.values.find((v) => v.id === id);
    g.values.push({
      id, label, ...(colour ? { swatch: colour } : {}), ...(delta ? { delta } : {}),
      ...(wasValue && "studio" in wasValue ? { studio: wasValue.studio } : {}),
    });
  }

  // rules: when the file is there, it says every rule; a product it does not name has none
  if (sheets.rules) {
    for (const b of built) delete b.p.rules;
    const ruleOf = owner("rules");
    for (const { line, cell } of rowsOf(sheets.rules, "rules", problems)) {
      const p = ruleOf(line, cell["product"]);
      if (!p) continue;
      const r = readRule(cell["when"], cell["not possible"], cell["reason (fr)"], cell["reason (en)"]);
      if (typeof r === "string") { at("rules", line, r); continue; }
      (p.rules ??= []).push(r);
    }
  }

  // each product through the admin form's own checks
  const products: SheetResult["products"] = [];
  built.forEach(({ p, line }, i) => {
    if (!p.finishes?.length) delete p.finishes;
    if (!p.options?.length) delete p.options;
    const position = (i + 1) * 10;
    const isNew = !now.has(p.slug);
    // a product with no picture yet is checked with a stand-in picture, then saved hidden until someone adds photos
    const hidden = !p.images.length;
    const probe = hidden ? { ...p, images: [{ src: "/catalog/none.jpg", w: 1, h: 1, alt: { fr: p.name, en: p.name } }] } : p;
    const r = parseProduct(toValues(probe, position));
    if (!r.ok) {
      const where = (k: string) => (k === "variants" ? "sizes.csv" : k === "finishes" || k === "options" ? "choices.csv" : k === "rules" ? "rules.csv" : `products.csv line ${line}`);
      // no size at all is said once below, in the sheets' words
      for (const [k, m] of Object.entries(r.errors)) if (k !== "variants" || p.variants.length) problems.push(`${where(k)}, ${p.name}: ${m}`);
    }
    if (!p.variants.length) problems.push(`sizes.csv, ${p.name}: no size; every product needs at least one size with its price.`);
    if (hidden) p.active = false;
    // said, never refused: a product may sell an option its 3D view does not draw (CON-169)
    const unseen = unseenInStudio(p);
    if (unseen.length) warnings.push(`choices.csv, ${p.name}: the 3D view does not show ${unseen.map((g) => `"${g.id}"`).join(", ")}; the product page says so next to "See it in 3D". If the studio can draw it, give it a studio parameter in Admin › Produits.`);
    products.push({ product: p, position, isNew, hidden });
  });
  return { products, problems, warnings };
}

// ---------------------------------------------------------------- what would change

const dh = (n: number) => `${n.toLocaleString("fr-FR").replace(/ /g, " ")} DH`;
/** stable JSON: the database (jsonb) gives keys back in its own order, which is no change */
const stable = (x: unknown): string =>
  Array.isArray(x) ? `[${x.map(stable).join(",")}]`
  : x && typeof x === "object" ? `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${stable((x as Record<string, unknown>)[k])}`).join(",")}}`
  : JSON.stringify(x) ?? "null";
const same = (a: unknown, b: unknown) => stable(a) === stable(b);

/** what changes between a product as it is and as the sheets say, in plain words; empty when nothing does */
export function describeChanges(before: Product, after: Product): string[] {
  const out: string[] = [];
  const fields: [string, (p: Product) => unknown][] = [
    ["family", (p) => p.category], ["name", (p) => p.name], ["kind", (p) => p.kind], ["collection", (p) => p.collection ?? null],
    ["description", (p) => p.description], ["materials", (p) => p.materials], ["days", (p) => p.leadDays],
    ["made to order", (p) => p.madeToOrder], ["fragile", (p) => !!p.fragile], ["featured", (p) => !!p.featured], ["rooms", (p) => p.rooms],
  ];
  for (const [what, get] of fields) if (!same(get(before), get(after))) out.push(`${what} changed`);
  if ((before.active !== false) !== (after.active !== false)) out.push(after.active === false ? "taken off sale" : "put on sale");

  const sizes = (p: Product) => new Map(p.variants.map((v) => [v.id, v]));
  const b = sizes(before), a = sizes(after);
  for (const [id, v] of a) {
    const o = b.get(id);
    if (!o) out.push(`new size ${v.label.en} at ${dh(v.price)}`);
    else {
      if (o.price !== v.price) out.push(`${v.label.en}: price ${dh(o.price)} → ${dh(v.price)}`);
      if (!same(o.label, v.label) || !same(o.dims, v.dims)) out.push(`${v.label.en}: wording changed`);
    }
  }
  for (const [id, v] of b) if (!a.has(id)) out.push(`size ${v.label.en} removed`);
  const kb = [...b.keys()], ka = [...a.keys()];
  if (!same(kb, ka) && kb.length === ka.length && kb.every((k) => a.has(k))) out.push("sizes reordered");

  type Opt = { label: { fr: string; en: string }; delta: number; swatch?: string };
  const opts = (p: Product) => {
    const m = new Map<string, Opt>();
    for (const f of p.finishes ?? []) m.set(`${FINISH}/${f.id}`, { label: f.label, delta: f.delta ?? 0, swatch: f.swatch });
    for (const g of p.options ?? []) for (const v of g.values) m.set(`${g.id}/${v.id}`, { label: v.label, delta: v.delta ?? 0, swatch: v.swatch });
    return m;
  };
  const ob = opts(before), oa = opts(after);
  for (const [k, v] of oa) {
    const o = ob.get(k);
    if (!o) out.push(`new option ${v.label.en}${v.delta ? ` (+${dh(v.delta)})` : ""}`);
    else {
      if (o.delta !== v.delta) out.push(`${v.label.en}: extra ${dh(o.delta)} → ${dh(v.delta)}`);
      if (!same(o.label, v.label) || o.swatch !== v.swatch) out.push(`${v.label.en}: wording or colour changed`);
    }
  }
  for (const [k, v] of ob) if (!oa.has(k)) out.push(`option ${v.label.en} removed`);
  const groups = (p: Product) => (p.options ?? []).map((g) => [g.id, g.label]);
  if (!same(groups(before), groups(after)) || !same([...ob.keys()], [...oa.keys()])) {
    if (!out.some((l) => /option/.test(l))) out.push("choices renamed or reordered");
  }
  if (!same(before.rules ?? [], after.rules ?? [])) out.push(`rules: ${(before.rules ?? []).length} before, ${(after.rules ?? []).length} after`);
  return out;
}
