import { describe, expect, test } from "vitest";
import { needsFor, parseQty, qtyLabel, specOf, sumNeeds } from "./bom";

const design = (spec: Record<string, unknown>) => ({ spec: { shape: "rect", width: 100, height: 50, frame: "none", glass: "clear", led: "none", antifog: false, mount: "wall", qty: 1, ...spec } });
const get = (ns: ReturnType<typeof needsFor>, kind: string) => ns.find((n) => n.kind === kind);

describe("bill of materials", () => {
  test("a plain rectangle: glass with 10 % waste, a mount and a box, nothing else", () => {
    const ns = needsFor(design({}));
    expect(ns.map((n) => n.kind)).toEqual(["glass", "mount", "packaging"]);
    // 1 m × 0.5 m with slightly rounded corners, plus 10 %
    expect(get(ns, "glass")!.qty).toBeGreaterThan(0.54);
    expect(get(ns, "glass")!.qty).toBeLessThanOrEqual(0.55);
    expect(get(ns, "glass")!.variant).toBe("clear");
    expect(get(ns, "mount")).toEqual({ kind: "mount", variant: "wall", qty: 1 });
  });

  test("a round one wastes more glass", () => {
    const g = get(needsFor(design({ shape: "round", width: 60, height: 60, glass: "bronze" })), "glass")!;
    expect(g.variant).toBe("bronze");
    expect(g.qty).toBeCloseTo(Math.PI * 0.3 * 0.3 * 1.15, 2);
  });

  test("frame, back LED with its driver, anti-fog, floor mount", () => {
    const ns = needsFor(design({ frame: "brass", led: "back", antifog: true, mount: "floor" }));
    const edge = get(ns, "led")!.qty;
    expect(edge).toBeGreaterThan(2.9);
    expect(edge).toBeLessThanOrEqual(3);
    expect(get(ns, "frame")).toEqual({ kind: "frame", variant: "brass", qty: Math.round(edge * 1.1 * 1000) / 1000 });
    expect(get(ns, "driver")!.qty).toBe(1);
    expect(get(ns, "antifog")!.qty).toBe(1);
    expect(get(ns, "mount")!.variant).toBe("floor");
  });

  test("a front LED is shorter than the edge", () => {
    const back = get(needsFor(design({ led: "back" })), "led")!.qty;
    const front = get(needsFor(design({ led: "front" })), "led")!.qty;
    expect(front).toBeCloseTo(back * 0.9, 2);
  });

  test("the item quantity and the row of mirrors multiply everything", () => {
    const one = needsFor(design({ led: "back" }));
    const six = needsFor(design({ led: "back", qty: 3 }), 2);
    for (const n of one) expect(get(six, n.kind)!.qty).toBeCloseTo(n.qty * 6, 2);
  });

  test("no design, no needs", () => {
    expect(needsFor(null)).toEqual([]);
    expect(needsFor({ spec: { shape: "rect" } })).toEqual([]);
    expect(specOf({ v: 1 })).toBeNull();
  });

  test("the same material across items is added up", () => {
    const all = sumNeeds([...needsFor(design({})), ...needsFor(design({ glass: "smoked" })), ...needsFor(design({}))]);
    expect(all.filter((n) => n.kind === "glass").map((n) => n.variant)).toEqual(["clear", "smoked"]);
    expect(get(all, "packaging")!.qty).toBe(3);
  });

  test("quantities typed and shown in French", () => {
    expect(parseQty("1,5")).toBe(1.5);
    expect(parseQty(" 12 ")).toBe(12);
    expect(parseQty("-2")).toBeNull();
    expect(parseQty("-2", { signed: true })).toBe(-2);
    expect(parseQty("abc")).toBeNull();
    expect(parseQty("1e9")).toBeNull();
    expect(qtyLabel(1.25, "m2")).toBe("1,25 m²");
    expect(qtyLabel(3, "piece")).toBe("3 pièces");
    expect(qtyLabel(1, "piece")).toBe("1 pièce");
  });
});

describe("frame extras (CON-84)", () => {
  test("a double line takes twice the moulding; a design saved before reads as a single line", () => {
    const one = get(needsFor(design({ frame: "oak" })), "frame")!.qty;
    const two = get(needsFor(design({ frame: "oak", double: true })), "frame")!.qty;
    expect(two).toBeCloseTo(one * 2, 2);
    expect(specOf(design({ frame: "oak" }))).toMatchObject({ fill: "panel", double: false });
  });
});
