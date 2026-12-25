import { describe, expect, it } from "vitest";
import { CATEGORIES, onQuote } from "./shop/catalog";
import { SEED_PRODUCTS } from "./shop/seed";
import { mad as madRaw } from "./shop/money";
import { lowestPrice, priced } from "./shop/pricing";
import type { Promotion } from "./shop/promotions";
import { DEFAULT_SETTINGS } from "./shop/settings";
import { categoryFacts, categoryMeta, categorySeo, createSeo, deliverySentence, pageSeo, photoSeo, productDescription, productTitle } from "./seoCopy";
import { legalDocIds } from "./legal";
import { pageIds } from "./pages";
import { roomSlugs } from "./roomPages";
import { locales } from "./site";

const mad = (n: number, lang = "fr") => madRaw(n, lang).replace(/ DH$/, "\u00a0DH");

// the lengths search results show without cutting (CON-283, docs/quality/seo-audit.md)
const titleOk = (t: string) => t.length >= 45 && t.length <= 60;
const descOk = (d: string) => d.length >= 120 && d.length <= 155;

describe("category pages (CON-283)", () => {
  for (const c of CATEGORIES) for (const lang of locales) {
    it(`${c.id} ${lang}: a 45–60 title, a 120–155 description, an intro and three questions`, () => {
      const { title, description } = categoryMeta(c.id, lang);
      expect(title, title).toSatisfy(titleOk);
      expect(description, description).toSatisfy(descOk);
      const s = categorySeo(c.id, categoryFacts(c.id, SEED_PRODUCTS), DEFAULT_SETTINGS, lang);
      expect(s.intro.length).toBeGreaterThanOrEqual(2);
      expect(s.faq).toHaveLength(3);
      for (const qa of s.faq) expect(qa.a.length).toBeGreaterThan(40);
    });
  }

  it("answers how much a made-to-measure mirror costs with the cheapest catalogue price", () => {
    const f = categoryFacts("miroirs", SEED_PRODUCTS);
    const cheapest = Math.min(...SEED_PRODUCTS.filter((p) => p.category === "miroirs" && !onQuote(p)).map((p) => lowestPrice(priced(p)).unit));
    expect(f.from).toBe(cheapest);
    const q = categorySeo("miroirs", f, DEFAULT_SETTINGS, "fr").faq[0];
    expect(q.q).toBe("Combien coûte un miroir sur mesure ?");
    expect(q.a).toContain(`Dès ${mad(cheapest)}`);
  });

  it("states the from price with the running promotion, as the cards show it", () => {
    const sale: Promotion = { id: "s", name: "s", scope: "categories", categories: ["miroirs"], products: [], kind: "percent", value: 10, startsAt: "2026-01-01T00:00:00Z", endsAt: null, code: null, active: true };
    const listed = categoryFacts("miroirs", SEED_PRODUCTS).from!;
    const onSale = categoryFacts("miroirs", SEED_PRODUCTS, { promotions: [sale], now: new Date("2026-06-01T00:00:00Z") }).from!;
    expect(onSale).toBeLessThan(listed);
  });

  it("leaves products switched off out of the count and the prices", () => {
    const off = SEED_PRODUCTS.map((p) => (p.category === "miroirs" ? { ...p, active: false } : p));
    expect(categoryFacts("miroirs", off)).toEqual({ count: 0, from: null, lead: null });
    const s = categorySeo("miroirs", categoryFacts("miroirs", off), DEFAULT_SETTINGS, "en");
    expect(s.faq[0].a.startsWith("The price")).toBe(true);
  });

  it("takes delivery prices and days from the shop settings, not typed in", () => {
    expect(deliverySentence(DEFAULT_SETTINGS, "fr")).toBe(`Livré et posé gratuitement jusqu’à 100 cm à Oujda ; ailleurs au Maroc, livraison de ${mad(90)} à ${mad(150)} en 1 à 5 jours.`);
    const dearer = { ...DEFAULT_SETTINGS, zones: DEFAULT_SETTINGS.zones.map((z) => (z.id === "maroc" ? { ...z, price: 200 } : z)) };
    expect(deliverySentence(dearer, "en")).toContain(`${mad(90, "en")} to ${mad(200, "en")}`);
  });
});

describe("product pages (CON-283, CON-285)", () => {
  for (const p of SEED_PRODUCTS) for (const lang of locales) {
    it(`${p.slug} ${lang}: a 45–60 title that leads with the kind and ends in Oujda, a 120–155 description`, () => {
      const t = productTitle(p, lang);
      expect(t.startsWith(`${p.kind[lang]} ${p.name}`)).toBe(true);
      expect(t).toMatch(/, (fait à |made in )?Oujda( \| Interya)?$/);
      expect(t, t).toSatisfy(titleOk);
      const d = productDescription(p, lowestPrice(priced(p)).unit, lang);
      expect(d, d).toSatisfy(descOk);
    });
  }

  it("says made in Oujda when the title is short, and drops the brand before going past 60", () => {
    const base = { finishes: undefined, variants: [{ label: { fr: "60 × 80 cm", en: "60 × 80 cm" } }] };
    const short = { ...base, name: "Bab", kind: { fr: "Tableau", en: "Painting" } } as Parameters<typeof productTitle>[0];
    expect(productTitle(short, "fr")).toBe("Tableau Bab — 60 × 80 cm, fait à Oujda | Interya");
    expect(productTitle(short, "en")).toBe("Painting Bab — 60 × 80 cm, made in Oujda | Interya");
    const long = { ...short, name: "Grande composition murale" };
    expect(productTitle(long, "fr")).toBe("Tableau Grande composition murale — 60 × 80 cm, Oujda");
  });

  it("keeps an abbreviation's capitals and lowers an ordinary first word (CON-445)", () => {
    const p = { name: "Lune", kind: { fr: "Miroir", en: "Mirror" }, variants: [] };
    const finish = (fr: string) => ({ ...p, finishes: [{ label: { fr, en: fr } }] }) as unknown as Parameters<typeof productTitle>[0];
    expect(productTitle(finish("LED blanc chaud"), "fr")).toContain("— LED blanc chaud");
    expect(productTitle(finish("Laiton brossé"), "fr")).toContain("— laiton brossé");
  });

  it("adds the from price and lead time to a short text, then where to ask, and cuts a long one on a word", () => {
    const p = { description: { fr: "Court.", en: "Short." }, leadDays: [3, 5] as [number, number] };
    expect(productDescription(p, 1200, "fr")).toBe(`Court. Dès ${mad(1200)}, fabriqué à Oujda en 3 à 5 jours, livré dans tout le Maroc. Une question ? L’atelier vous répond sur WhatsApp.`);
    const enough = { ...p, description: { fr: "x".repeat(60), en: "x".repeat(60) } };
    expect(productDescription(enough, 1200, "fr")).not.toContain("WhatsApp");
    const long = { ...p, description: { fr: "mot ".repeat(60).trim(), en: "word ".repeat(60).trim() } };
    const cut = productDescription(long, 1200, "en");
    expect(cut.length).toBeLessThanOrEqual(155);
    expect(cut.endsWith("word…")).toBe(true);
  });
});

describe("every other indexable page (CON-285)", () => {
  const all = Object.entries(pageSeo).flatMap(([id, c]) => locales.map((lang) => ({ id, lang, ...c[lang] })));
  for (const { id, lang, title, description } of all) {
    it(`${id} ${lang}: a 45–60 title that names Interya, a 120–155 description`, () => {
      expect(title, title).toSatisfy(titleOk);
      expect(title).toContain("Interya");
      expect(description, description).toSatisfy(descOk);
    });
  }

  it("covers every content page, room page and legal page", () => {
    for (const id of [...pageIds, ...roomSlugs, ...legalDocIds, "catalogue", "conseil", "configurateur", "pieces", "realisations", "journal"]) expect(pageSeo).toHaveProperty([id]);
  });

  it("gives every page its own title and description, across both languages", () => {
    const titles = [...all.map((x) => x.title), ...CATEGORIES.flatMap((c) => locales.map((l) => categoryMeta(c.id, l).title)), ...locales.flatMap((l) => [createSeo[l].title, photoSeo[l].title])];
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(all.map((x) => x.description)).size).toBe(all.length);
  });
});

describe("create and photo pages (CON-283)", () => {
  for (const [name, c] of [["create", createSeo], ["photo", photoSeo]] as const) for (const lang of locales) {
    it(`${name} ${lang}: title, description, a paragraph and three questions`, () => {
      expect(c[lang].title, c[lang].title).toSatisfy(titleOk);
      expect(c[lang].description, c[lang].description).toSatisfy(descOk);
      expect(c[lang].about.length).toBeGreaterThan(200);
      expect(c[lang].faq).toHaveLength(3);
    });
  }
});
