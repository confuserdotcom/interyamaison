import { describe, expect, it } from "vitest";
import { ROW_GAP, centres } from "./mirror";
import {
  EYE_LEVEL, HAND, WALL, type Box, align, arrangements, clampToWall, distances, distribute, guides, layout, nudge, setBox, snap,
  furnitureOf, pieceHome, pieceSize, placePiece, overlaps, avoid, freeSpot, PIECE_GAP, ADD_GAP, mayStack, woodUnder,
} from "./placement";
import { defaultPiece, neonHeight } from "./shop/pieces";

const box = (b: Partial<Box> = {}): Box => ({ x: 0, y: 100, w: 60, h: 80, ...b });
const console_ = { x: 40, w: 120, top: 84 };

describe("layout", () => {
  it("lays a row exactly where centres() puts it (eng D4)", () => {
    for (const qty of [1, 2, 3, 4]) {
      for (const [x, w] of [[0, 60], [10, 60], [-20, 45], [33, 100]]) {
        expect(layout("row", qty, w, 90).map((p) => x + p.dx)).toEqual(centres({ x, width: w, qty }));
      }
    }
  });
  it("keeps every piece of a row at the same height", () => {
    expect(layout("row", 3, 60, 90).every((p) => p.dy === 0)).toBe(true);
  });
  it("stacks a column upwards with the gap", () => {
    expect(layout("column", 3, 60, 50)).toEqual([{ dx: 0, dy: 0 }, { dx: 0, dy: 50 + ROW_GAP }, { dx: 0, dy: 2 * (50 + ROW_GAP) }]);
  });
  it("makes a 2 by 2 grid of four, centred", () => {
    const g = layout("grid", 4, 60, 50, 10);
    expect(g.map((p) => p.dx).sort((a, b) => a - b)).toEqual([-35, -35, 35, 35]);
    expect(new Set(g.map((p) => p.dy))).toEqual(new Set([0, 60]));
  });
  it("centres the short last row of a grid of three", () => {
    const g = layout("grid", 3, 60, 50, 10);
    const bottom = g.filter((p) => p.dy === 0);
    expect(bottom).toEqual([{ dx: 0, dy: 0 }]);
  });
  it("steps a gallery up and down, the middle one highest", () => {
    const g = layout("gallery", 3, 60, 90);
    expect(g.map((p) => p.dy)).toEqual([0, 30, 0]);
    expect(layout("gallery", 2, 60, 90).every((p) => p.dy === 0)).toBe(true);
  });
  it("always gives one place per piece, never fewer than one", () => {
    for (const a of arrangements) {
      expect(layout(a, 4, 60, 60)).toHaveLength(4);
      expect(layout(a, 0, 60, 60)).toHaveLength(1);
    }
  });
  it("measures the box around a set", () => {
    expect(setBox({ x: 0, y: 100 }, "row", 3, 60, 80, 10)).toEqual({ x: 0, y: 100, w: 200, h: 80 });
    expect(setBox({ x: 5, y: 100 }, "column", 2, 60, 80, 10)).toEqual({ x: 5, y: 100, w: 60, h: 170 });
  });
});

describe("clampToWall", () => {
  it("keeps a box inside the wall's margins", () => {
    const b = clampToWall(box({ x: 9999, y: 9999 }));
    expect(b.x + b.w / 2).toBe(WALL.width / 2 - WALL.margin);
    expect(b.y + b.h).toBe(WALL.height - WALL.margin);
    expect(clampToWall(box({ x: -9999, y: -50 }))).toMatchObject({ x: -(WALL.width / 2 - WALL.margin - 30), y: 0 });
  });
  it("centres a box bigger than the wall instead of throwing it off", () => {
    expect(clampToWall(box({ w: 900, x: 200 })).x).toBe(0);
  });
});

describe("snap", () => {
  const lines = guides(console_, [box({ x: -150, y: 120, w: 40, h: 40 })]);
  it("snaps a centre within 3 cm onto the wall's centre line", () => {
    const { box: b, hit } = snap(box({ x: 2.5, y: 37 }), lines);
    expect(b.x).toBe(0);
    expect(hit.map((g) => g.label)).toContain("wall-centre");
  });
  it("leaves a box alone when nothing is within 3 cm", () => {
    const b = box({ x: -90, y: 200 });
    expect(snap(b, lines)).toEqual({ box: b, hit: [] });
  });
  it("snaps an edge as well as a centre: the left edge onto the furniture's left side", () => {
    const { box: b } = snap(box({ x: -20 + 30 + 2, y: 200 }), lines);
    expect(b.x - b.w / 2).toBe(console_.x - console_.w / 2);
  });
  it("snaps the bottom onto another piece's bottom, and the middle onto eye level", () => {
    expect(snap(box({ x: -90, y: 121, h: 41 }), lines).box.y).toBe(120);
    expect(snap(box({ x: -90, y: EYE_LEVEL - 40 + 2 }), lines).box.y).toBe(EYE_LEVEL - 40);
  });
  it("takes the nearest line when two are in reach", () => {
    const { box: b } = snap(box({ x: 1, y: 300 }), [{ axis: "x", at: 3, label: "a" }, { axis: "x", at: 0, label: "b" }]);
    expect(b.x).toBe(0);
  });
});

describe("align", () => {
  it("sends a box to each side of the wall, inside the margin", () => {
    expect(align(box(), "left").x).toBe(-(WALL.width / 2 - WALL.margin - 30));
    expect(align(box({ x: 77 }), "centre").x).toBe(0);
    expect(align(box(), "right").x).toBe(WALL.width / 2 - WALL.margin - 30);
    expect(align(box(), "top").y).toBe(WALL.height - WALL.margin - 80);
    expect(align(box(), "middle").y).toBe((WALL.height - 80) / 2);
  });
  it("hangs a box a hand above the furniture, centred on it", () => {
    expect(align(box(), "furniture", console_)).toMatchObject({ x: 40, y: 84 + HAND });
    expect(align(box(), "bottom", console_).y).toBe(84 + HAND);
    expect(align(box({ x: 5 }), "furniture", null)).toMatchObject({ x: 5, y: 100 });
  });
  it("puts the centre at eye level", () => {
    const b = align(box(), "eye");
    expect(b.y + b.h / 2).toBe(EYE_LEVEL);
  });
  it("never leaves the wall, even for a tall piece at eye level", () => {
    const b = align(box({ h: 280 }), "eye");
    expect(b.y + b.h).toBeLessThanOrEqual(WALL.height);
    expect(b.y).toBeGreaterThanOrEqual(0);
  });
});

describe("distribute, nudge, distances", () => {
  it("spreads boxes with an even gap around their middle, keeping their order", () => {
    const out = distribute([box({ x: 50, w: 40 }), box({ x: -100, w: 60 }), box({ x: 0, w: 20 })], 10);
    expect(out.map((b) => b.x)).toEqual([20, -70, -20]);
  });
  it("nudges by a centimetre and stops at the wall", () => {
    expect(nudge(box(), 1, -1)).toMatchObject({ x: 1, y: 99 });
    expect(nudge(box({ x: WALL.width / 2 - WALL.margin - 30 }), 10, 0).x).toBe(WALL.width / 2 - WALL.margin - 30);
  });
  it("measures to the floor, the ceiling, and the furniture under the piece", () => {
    expect(distances(box({ x: 40 }), console_)).toEqual({ floor: 100, ceiling: 120, furniture: 16 });
    expect(distances(box({ x: -250 }), console_).furniture).toBeNull();
  });
});

describe("pieces on the wall", () => {
  const neon = defaultPiece("neon"), art = defaultPiece("art"), wood = defaultPiece("wood"), paper = defaultPiece("wallpaper");
  it("knows the furniture of each room: the salon's counter runs the wall, a shop has none", () => {
    expect(furnitureOf("living")).toEqual({ x: 0, w: 130, top: 84 });
    expect(furnitureOf("salon")).toEqual({ x: 0, w: 580, top: 84 });
    expect(furnitureOf("salon", { ...WALL, width: 300 })).toEqual({ x: 0, w: 280, top: 84 });
    expect(furnitureOf("shop")).toBeNull();
  });
  it("sizes each piece; wallpaper has no size of its own", () => {
    expect(pieceSize(neon)).toEqual({ w: neon.kind === "neon" ? neon.width : 0, h: neon.kind === "neon" ? neonHeight(neon) : 0 });
    expect(pieceSize(art)).toEqual({ w: 60, h: 80 });
    expect(pieceSize(paper)).toBeNull();
  });
  it("starts each piece where the studio always hung it", () => {
    const n = pieceHome(neon)!, h = pieceSize(neon)!.h;
    expect(n.x).toBe(0);
    expect(n.y + h / 2).toBe(160);
    expect(pieceHome(art)).toEqual({ x: 0, y: 150 - 40 });
    expect(pieceHome(wood)).toEqual({ x: 0, y: 0 });
    expect(pieceHome(paper)).toBeNull();
  });
  it("keeps a moved piece on the wall, and lets a floor-to-ceiling piece stand on the floor", () => {
    expect(placePiece(art, { x: 9999, y: -40 })).toEqual({ x: 300 - 10 - 30, y: 0 });
    expect(placePiece(wood, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(placePiece(paper, { x: 0, y: 0 })).toBeNull();
  });
});

describe("several pieces on one wall (CON-32)", () => {
  const b = (x: number, y: number, w = 60, h = 80): Box => ({ x, y, w, h });
  it("tells boxes that cover the same spot from boxes that only touch", () => {
    expect(overlaps(b(0, 100), b(30, 120))).toBe(true);
    expect(overlaps(b(0, 100), b(60, 100))).toBe(false);
    expect(overlaps(b(0, 100), b(0, 180))).toBe(false);
  });
  it("leaves a box that covers nothing where it is", () => {
    expect(avoid(b(-100, 100), [b(100, 100)])).toEqual(b(-100, 100));
  });
  it("moves a box the least it can, out of the way, the gap from the other piece", () => {
    // 20 cm into the right of the other piece: back out past its right edge, 5 cm clear
    expect(avoid(b(40, 100), [b(0, 100)])).toEqual(b(60 + PIECE_GAP, 100));
    // a little over its top: up above it
    expect(avoid(b(0, 170), [b(0, 100)])).toEqual(b(0, 180 + PIECE_GAP));
    // touching is too close; the gap asked for is kept
    expect(avoid(b(60, 100), [b(0, 100)])).toEqual(b(60 + PIECE_GAP, 100));
    expect(avoid(b(60, 100), [b(0, 100)], WALL, false, 0)).toEqual(b(60, 100));
  });
  it("slides a piece standing on the floor sideways only", () => {
    expect(avoid(b(10, 0), [b(0, 0, 60, 300)], WALL, true)).toEqual(b(60 + PIECE_GAP, 0));
  });
  it("rounds outward, so an odd-sized piece never pokes into the next by half a centimetre", () => {
    const got = avoid(b(10, 100, 61), [b(0, 100, 61)])!;
    expect(overlaps(got, b(0, 100, 61))).toBe(false);
    expect(Number.isInteger(got.x)).toBe(true);
  });
  it("keeps the box on the wall, and says so when there is no room left", () => {
    const got = avoid(b(255, 100), [b(230, 100)])!;
    expect(got.x + got.w / 2).toBeLessThanOrEqual(WALL.width / 2 - WALL.margin);
    expect(overlaps(got, b(230, 100))).toBe(false);
    const narrow = { ...WALL, width: 100 };
    expect(avoid(b(0, 100, 60, 260), [b(0, 100, 60, 260)], narrow)).toBeNull();
  });
  it("finds a free spot for a new piece, starting from its usual one", () => {
    const art = defaultPiece("art");
    const home = pieceHome(art)!, size = pieceSize(art)!;
    expect(freeSpot(art, [])).toEqual(home);
    const spot = freeSpot(art, [{ x: 0, y: home.y, ...size }])!;
    expect(overlaps({ ...spot, ...size }, { x: 0, y: home.y, ...size })).toBe(false);
    // beside a tall mirror, 20 cm from it, at its usual height, even when just under it would be nearer
    const mirror = { x: 0, y: 100, w: 80, h: 160 };
    expect(freeSpot(art, [mirror])).toEqual({ x: 40 + ADD_GAP + 30, y: home.y });
    expect(freeSpot(defaultPiece("wallpaper"), [])).toBeNull();
  });
});

describe("a neon or a mirror on a wood wall (CON-300, CON-305)", () => {
  it("only a wood wall and a neon or a mirror may cover each other", () => {
    const kinds = ["mirror", "neon", "art", "wood", "wallpaper"];
    const pairs = kinds.flatMap((a) => kinds.filter((k) => mayStack(a, k)).map((k) => `${a}+${k}`));
    expect(pairs).toEqual(["mirror+wood", "neon+wood", "wood+mirror", "wood+neon"]);
  });
  it("hangs on the face of the wood under it, and on the wall anywhere else", () => {
    const neon = { x: 0, y: 140, w: 90, h: 40 };
    const wood = { box: { x: 0, y: 0, w: 200, h: 250 }, style: "slats" as const };
    expect(woodUnder(neon, [wood])).toBe(wood);
    expect(woodUnder({ ...neon, x: 220 }, [wood])).toBeNull();
    expect(woodUnder(neon, [])).toBeNull();
    // over two of them, on the one that stands out most
    const screen = { ...wood, style: "screen" as const };
    expect(woodUnder(neon, [wood, screen])).toBe(screen);
    expect(woodUnder(neon, [screen, wood])).toBe(screen);
  });
});
