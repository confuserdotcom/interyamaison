import { describe, expect, test } from "vitest";
import { MIN, REQUIRED } from "@/lib/ai/shotPlan";
import { checkBatch } from "@/scripts/catalogue/batch.mjs";
import type { Img, OptionRule, Product, ProposedImg } from "./catalog";
import { SEED_PRODUCTS } from "./catalog";
import { COVERAGE_CAP, coverage, lookingKeys, worklistItem } from "./coverage";

const T = { fr: "x", en: "x" };
const pic = (shot: string, shows: Record<string, string>, src = `${shot}-${JSON.stringify(shows)}`): Img => ({ src, w: 2000, h: 2500, alt: T, shot, shows });
const rule = (r: Omit<OptionRule, "why">): OptionRule => ({ ...r, why: T });

/** 2 sizes, 2 finishes, a visible frame option and an invisible anti-fog option */
const P = {
  slug: "test-mirror",
  variants: [{ id: "60", label: T, price: 1000, dims: T }, { id: "80", label: T, price: 1500, dims: T }],
  finishes: [{ id: "warm", label: T, swatch: "#fff" }, { id: "cool", label: T, swatch: "#eee" }],
  options: [
    { id: "frame", label: T, values: [{ id: "none", label: T }, { id: "oak", label: T }] },
    { id: "antifog", label: T, looks: false, values: [{ id: "no", label: T }, { id: "yes", label: T }] },
  ],
  images: [] as Img[],
} as unknown as Product;

describe("lookingKeys", () => {
  test("size and finish always count; a group counts unless looks is false", () => {
    expect(lookingKeys(P)).toEqual(["size", "finish", "frame"]);
  });
});

describe("coverage", () => {
  test("nothing photographed: every looking configuration, for every shot asked", () => {
    const c = coverage(P, ["packshot"]);
    // 2 sizes x 2 finishes x 2 frames; anti-fog does not multiply
    expect(c.total).toBe(8);
    expect(c.needs).toHaveLength(8);
    expect(c.configurations).toBe(8);
    expect(c.needs[0]).toEqual({ slug: "test-mirror", shot: "packshot", shows: { size: "60", finish: "warm", frame: "none" } });
    expect(coverage(P).total).toBe(8 * REQUIRED.length);
  });

  test("a picture with fewer shows covers many configurations", () => {
    // one packshot of the warm LED, whatever the size and the frame: covers 4 of 8
    const c = coverage({ ...P, images: [pic("packshot", { finish: "warm" })] }, ["packshot"]);
    expect(c.total).toBe(4);
    expect(c.needs.every((n) => n.shows.finish === "cool")).toBe(true);
  });

  test("a picture of another shot, or with no shot, covers nothing here", () => {
    const loose: Img = { src: "x", w: 1, h: 1, alt: T };
    expect(coverage({ ...P, images: [pic("angle", {}), loose] }, ["packshot"]).total).toBe(8);
  });

  test("a picture naming a value the configuration does not have covers nothing", () => {
    expect(coverage({ ...P, images: [pic("packshot", { finish: "gold" })] }, ["packshot"]).total).toBe(8);
  });

  test("proposed pictures count, unless asked not to", () => {
    const proposed: ProposedImg[] = [{ src: "p.png", w: 2000, h: 2500, shot: "packshot", shows: {}, source: "render", sha256: "a".repeat(64), bytes: 1 }];
    expect(coverage({ ...P, proposed }, ["packshot"]).total).toBe(0);
    expect(coverage({ ...P, proposed }, ["packshot"], { proposed: false }).total).toBe(8);
  });

  test("a configuration a rule forbids is not asked for", () => {
    const ruled = { ...P, rules: [rule({ if: { size: "60" }, not: { frame: ["oak"] } })] };
    const c = coverage(ruled, ["packshot"]);
    expect(c.total).toBe(6);
    expect(c.needs.some((n) => n.shows.size === "60" && n.shows.frame === "oak")).toBe(false);
  });

  test("a rule on an invisible group forbids nothing a picture shows while one allowed way remains", () => {
    // 60 cm cannot have anti-fog, but 60 cm without it can: the 60 cm still needs its pictures
    const ruled = { ...P, rules: [rule({ if: { size: "60" }, not: { antifog: ["yes"] } })] };
    expect(coverage(ruled, ["packshot"]).total).toBe(8);
  });

  test("the list is capped and the total says how many past the cap", () => {
    const c = coverage(P, ["packshot", "angle"], { cap: 5 });
    expect(c.needs).toHaveLength(5);
    expect(c.total).toBe(16);
    expect(COVERAGE_CAP).toBeGreaterThan(0);
  });

  test("too many configurations to count: said, not listed", () => {
    const big = { ...P, options: Array.from({ length: 7 }, (_, i) => ({ id: `g${i}`, label: T, values: ["a", "b", "c", "d"].map((id) => ({ id, label: T })) })) };
    const c = coverage(big as unknown as Product, ["packshot"]);
    expect(c.configurations).toBeNull();
    expect(c.needs).toEqual([]);
  });

  test("a product with one size and no finish needs one picture per shot", () => {
    const one = { slug: "one", variants: [P.variants[0]], images: [] } as unknown as Product;
    expect(coverage(one, ["packshot"]).needs).toEqual([{ slug: "one", shot: "packshot", shows: { size: "60" } }]);
  });

  test("every seed product can be counted", () => {
    for (const p of SEED_PRODUCTS) expect(coverage(p).configurations, p.slug).not.toBeNull();
  });
});

describe("worklist item, and back as a batch item", () => {
  test("says the smallest size and the ratio a picture needs", () => {
    expect(worklistItem({ slug: "s", shot: "packshot", shows: { size: "60" } })).toEqual({
      slug: "s", shot: "packshot", shows: { size: "60" }, source: "render", minWidth: 2 * MIN.packshot, ratio: "4:5", w: 2 * MIN.packshot, h: 2.5 * MIN.packshot,
    });
    expect(worklistItem({ slug: "s", shot: "room", shows: {} })).toMatchObject({ ratio: "16:9", w: 2000, h: 1125 });
  });

  test("a worklist item, completed with its file and hash, passes the batch checks", () => {
    // Lune without its pictures, so it needs every shot (its test renders cover them all)
    const lune = { ...SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!, images: [] };
    const items = coverage(lune).needs.map(worklistItem).map((it, i) => ({ ...it, file: `f${i}.png`, sha256: i.toString(16).padStart(64, "0") }));
    const files = new Map(items.map((it) => [it.file, { sha256: it.sha256, bytes: 10, w: it.w, h: it.h, format: "png" }]));
    const { errors, plan } = checkBatch({ pipeline: "test", version: "1", at: "2026-12-14T00:00:00Z", items }, [{ slug: lune.slug, data: lune }], files);
    expect(items.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    expect(plan).toHaveLength(items.length);
  });
});
