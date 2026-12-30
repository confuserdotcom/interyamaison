// What the owner saw on 2026-12-30: a television made smaller left the drawers on top of each other, and a new niche or
// shelf ignored the size of the screen. Here a few thousand visits are played at random, and nothing may touch anything.
import { describe, expect, it } from "vitest";
import { MIRROR_CM, START, TV_SIZES, type Wall, addItem, choose, itemsOf, mirrorShapes, screenOf, shelvesOf } from ".";
import { type Rect, layout } from "./layout";

const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.1 && b.x < a.x + a.w - 0.1 && a.y < b.y + b.h - 0.1 && b.y < a.y + a.h - 0.1;
/** everything drawn on a wall, by name */
const things = (w: Wall): [string, Rect][] => {
  const l = layout(w), m = w.work === "entree" && w.mirror !== "none" ? MIRROR_CM[w.mirror] : null;
  return [...l.boards.map((r): [string, Rect] => ["shelf", r]), ...l.bays.map((r): [string, Rect] => ["niche", r]), ...l.bodies.map((r): [string, Rect] => ["drawer", r]),
    ...l.props.filter((p) => p.kind === "tv" || p.kind === "books").map((r): [string, Rect] => [r.kind, r]), ...(m ? [["mirror", { x: (w.width - m.w) / 2, y: 152 - m.h / 2, w: m.w, h: m.h }] as [string, Rect]] : [])];
};
const wrong = (w: Wall) => {
  const all = things(w), out: string[] = [];
  all.forEach(([a, r], i) => {
    if (r.x < -0.1 || r.x + r.w > w.width + 0.1 || r.y < 0 || (a !== "mirror" && r.y + r.h > w.height + 0.1)) out.push(`${a} outside`);
    if (a === "shelf" && r.w < 28) out.push(`shelf of ${r.w} cm`);
    all.slice(i + 1).forEach(([b, s]) => { if (hit(r, s)) out.push(`${a} on ${b}`); });
  });
  return out;
};
const add = (w: Wall, kind: "niche" | "drawer") => { const items = addItem(w, itemsOf(w), kind); return items ? choose(w, { items }).wall : w; };
const places = (w: Wall) => w.items!.map(({ kind, x, y, w: wide, h }) => ({ kind, x, y, wide, h }));

describe("a wall whose size changes", () => {
  it("never puts one thing on another, whatever a visitor does and in whatever order", () => {
    let seed = 7;
    const pick = <T,>(list: readonly T[]): T => list[(seed = (seed * 48271) % 2147483647) % list.length];
    const storages = [[], ["shelves"], ["niches"], ["drawers"], ["shelves", "niches"], ["shelves", "drawers"], ["niches", "drawers"], ["shelves", "niches", "drawers"]] as const;
    for (let visit = 0; visit < 2500; visit++) {
      const work = pick(["tv", "tv", "entree", "mur"] as const);
      let w = choose(START, { work }).wall;
      const told = [work as string];
      for (let step = 0; step < 9; step++) {
        const what = pick(["size", "size", "width", "height", "storage", "niche", "drawer", "mirror", "unit"] as const);
        const patch: Partial<Wall> | null = what === "size" ? (work === "tv" ? { tv: pick([...TV_SIZES, 24, 100]) } : { width: pick([80, 100, 140, 185, 220, 300]) }) : what === "width" ? { width: pick([90, 130, 200, 260, 340, 450]) }
          : what === "height" ? { height: pick([200, 220, 250, 280]) } : what === "storage" ? { storage: pick(storages) } : what === "mirror" ? { mirror: pick(mirrorShapes) } : what === "unit" ? { unit: pick([true, false]) } : null;
        w = patch ? choose(w, patch).wall : add(w, what as "niche" | "drawer");
        told.push(patch ? JSON.stringify(patch) : `+${what}`);
        expect(wrong(w), told.join(" ")).toEqual([]);
      }
    }
  }, 30_000);

  it("brings back exactly what was there when a size is tried and left", () => {
    let w = choose(START, { work: "tv" }).wall;
    w = add(choose(w, { tv: 85 }).wall, "niche");
    const before = places(w);
    for (const tv of [...TV_SIZES, 24, 43]) w = choose(w, { tv }).wall;
    expect(places(choose(w, { tv: 85 }).wall)).toEqual(before);
  });

  it("gives a niche and a shelf the width of the screen, and keeps it when the television changes", () => {
    for (const from of TV_SIZES) for (const to of TV_SIZES) {
      let w = choose(choose(START, { work: "tv" }).wall, { tv: from }).wall;
      w = add(choose(w, { storage: ["drawers", "shelves"] }).wall, "niche");
      w = choose(w, { tv: to }).wall;
      const screen = screenOf(w), niche = w.items!.find((i) => i.kind === "niche")!, tag = `${from} to ${to} inches`;
      expect(Math.abs(niche.w - screen.w), tag).toBeLessThanOrEqual(8);
      expect(niche.x + niche.w / 2, tag).toBe(w.width / 2);
      expect(shelvesOf(w).length, tag).toBeGreaterThan(0);
      for (const s of shelvesOf(w)) expect(s.w, tag).toBeCloseTo(screen.w, 5);
    }
  });

  it("keeps the drawers in one row, all as wide, in the middle", () => {
    for (const from of TV_SIZES) for (const to of TV_SIZES) {
      const w = choose(add(add(choose(choose(START, { work: "tv" }).wall, { tv: from }).wall, "niche"), "drawer"), { tv: to }).wall;
      const row = w.items!.filter((i) => i.kind === "drawer" && i.y === 20), left = Math.min(...row.map((i) => i.x)), right = Math.max(...row.map((i) => i.x + i.w));
      expect(new Set(row.map((i) => i.w)).size, `${from} to ${to}`).toBe(1);
      expect(Math.abs(left - (w.width - right)), `${from} to ${to}`).toBeLessThanOrEqual(5);
    }
  });

  it("says the wall is full instead of dropping a drawer over the screen", () => {
    let w = choose(START, { work: "tv" }).wall;
    for (let i = 0; i < 8; i++) w = add(w, "drawer");
    for (const d of w.items!) expect(d.y + d.h).toBeLessThanOrEqual(screenOf(w).y);
    expect(addItem(w, w.items!, "drawer")).toBeNull();
  });
});
