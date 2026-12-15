import { describe, expect, test } from "vitest";
import { DEFAULT_SPEC, normalize } from "@/lib/mirror";
import { makeShape, parseSvg } from "@/lib/customOutline";
import { designLink, designPicture, designRows } from "./design";

describe("a saved design in the admin", () => {
  const spec = normalize({ ...DEFAULT_SPEC, shape: "round", width: 70, height: 70, frame: "none", led: "none", qty: 2 });

  test("reads in the configurator's own words", () => {
    const rows = Object.fromEntries(designRows(spec));
    expect(rows["Forme"]).toBe("Ronde");
    expect(rows["Dimensions"]).toBe("70 cm de diamètre");
    expect(rows["Cadre"]).toBe("Sans cadre");
  });

  test("says where a standing mirror stands: on the counter in a salon, on the floor elsewhere (CON-127)", () => {
    const standing = (room: "salon" | "living", lang: "fr" | "en") =>
      Object.fromEntries(designRows(normalize({ ...DEFAULT_SPEC, room, mount: "floor" }), lang));
    expect(standing("salon", "fr")["Pose"]).toBe("Posé sur le comptoir");
    expect(standing("salon", "en")["Mounting"]).toBe("On the counter");
    expect(standing("living", "fr")["Pose"]).toBe("Posé au sol");
  });

  test("its picture keeps the real proportions and fits the box", () => {
    const tall = designPicture(normalize({ ...DEFAULT_SPEC, shape: "rect", width: 50, height: 150 }));
    const nums = tall.outer.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    expect(h / w).toBeGreaterThan(2.6);
    expect(Math.max(...ys)).toBeLessThanOrEqual(280);
    expect(designPicture(spec).glow).toBeNull();
    expect(designPicture(spec).framed).toBe(false);
  });

  test("opens again in the configurator", () => {
    expect(designLink("s=round&w=70")).toMatch(/\/fr\/configurateur\?s=round&w=70$/);
  });
  test("a client's own design reads as theirs, drawn in its own outline", () => {
    const made = makeShape(parseSvg(`<svg><polygon points="0,0 100,0 100,150 50,200 0,150"/></svg>`), 60, { width: [30, 140], height: [30, 200] });
    if (!made.ok) throw new Error("the design should be made");
    const own = normalize({ ...DEFAULT_SPEC, shape: "custom", custom: made.shape, width: made.width });
    expect(Object.fromEntries(designRows(own))["Forme"]).toBe("Votre dessin");
    const pic = designPicture(own);
    const nums = pic.outer.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    expect((Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs))).toBeCloseTo(2, 0);
  });
});

describe("a mirror in a frame of its own outline (CON-71)", () => {
  const s = normalize({ ...DEFAULT_SPEC, shape: "round", frame: "oak", fo: "square", pm: 10, width: 90, height: 90 });

  test("gives the panel's size, the frame's outline and the glass's own size, in fr and en", () => {
    const fr = Object.fromEntries(designRows(s, "fr"));
    expect(fr["Dimensions"]).toBe("90 × 90 cm");
    expect(fr["Forme du cadre"]).toBe("Carré, panneau de 10 cm");
    expect(fr["Miroir"]).toMatch(/^Ronde, 70 cm de diamètre$/);
    const en = Object.fromEntries(designRows(s, "en"));
    expect(en["Frame shape"]).toBe("Square, 10 cm panel");
  });

  test("draws the panel round the glass", () => {
    const p = designPicture(s);
    expect(p.framed).toBe(true);
    expect(p.outer).not.toBe(p.glass);
  });
});
