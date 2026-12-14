import { describe, expect, test } from "vitest";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { ARTWORKS } from "@/lib/shop/pieces";
import { CONFIG_LABEL, describeConfig, keepQuery, openQuery } from "./config3d";

describe("a product's 3D setting in plain words (CON-137)", () => {
  test("a mirror reads as shape, size, frame, light and room", () => {
    expect(describeConfig("mirror", "r=bath&s=oval&w=60&h=120&f=none&l=back")).toBe("Ovale, 60 × 120 cm, sans cadre, rétroéclairé, salle de bain");
  });
  test("a round mirror gives its diameter", () => {
    expect(describeConfig("mirror", "r=bath&s=round&w=80&h=80&f=none&l=back")).toMatch(/^Ronde, 80 cm de diamètre, /);
  });
  test("the other kinds name what the client sees", () => {
    expect(describeConfig("neon", "text=salam&font=script&color=pink&w=90")).toMatch(/^« salam », manuscrite, /);
    expect(describeConfig("wood", "style=slats&wood=oak&w=120&h=240")).toBe("Tasseaux, chêne, 120 × 240 cm");
    expect(describeConfig("wallpaper", "pattern=zellige&color=green")).toMatch(/^Zellige, vert, /);
    expect(describeConfig("art", "art=peony&w=60&h=80&frame=brass")).toBe("Tableau « Pivoine », 60 × 80 cm, doré");
  });
  test("an empty setting still reads (the studio's default piece)", () => {
    for (const k of Object.keys(CONFIG_LABEL) as (keyof typeof CONFIG_LABEL)[]) expect(describeConfig(k, "")).not.toBe("");
  });
  test("every catalogue product's setting reads without a code word", () => {
    for (const p of SEED_PRODUCTS.filter((x) => x.config)) {
      const line = describeConfig(p.config!.type, p.config!.query);
      expect(line, p.slug).not.toMatch(/undefined|NaN|=/);
    }
  });
  test("every built-in painting has a name, never its code", () => {
    for (const id of Object.keys(ARTWORKS)) expect(describeConfig("art", `art=${id}`)).not.toContain(`« ${id} »`);
  });
});

describe("opening the studio and keeping what was set", () => {
  test("a mirror opens on its own address; other pieces say their kind first", () => {
    expect(openQuery("mirror", "r=bath&s=oval")).toBe("r=bath&s=oval");
    expect(openQuery("neon", "text=salam&w=90")).toBe("type=neon&text=salam&w=90");
    expect(openQuery("wood", "")).toBe("type=wood");
    expect(openQuery("neon", "type=art&text=salam")).toBe("type=neon&text=salam");
  });
  test("keeping drops the kind, the visit's context and the version", () => {
    expect(keepQuery("?type=neon&text=salam&w=90&r=living&c=f2ede6&from=neon-salam&embed=admin")).toBe("text=salam&w=90&r=living&c=f2ede6");
    expect(keepQuery("v=1&r=bath&s=oval&upload=x")).toBe("r=bath&s=oval");
  });
  test("what the studio writes reads back the same piece", () => {
    const kept = keepQuery(openQuery("mirror", "r=bath&s=oval&w=60&h=120&f=none&l=back"));
    expect(describeConfig("mirror", kept)).toBe(describeConfig("mirror", "r=bath&s=oval&w=60&h=120&f=none&l=back"));
  });
});
