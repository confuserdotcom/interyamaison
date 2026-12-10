import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BIT_RADIUS_MM, MAX_POINTS, type Contour, type Limits, aspectOf, chain, customPoints, decodeShape, encodeShape,
  GAP, makeShape, outerContour, parseDxf, parseSvg, pathContours, readDesign, selfCrosses, signedArea,
  readOutlines, shapeFrom, simplify, smoothInside, tightestInside, toMillimetres, widthRange,
} from "./customOutline";

const LIMITS: Limits = { width: [30, 140], height: [30, 200] };

/** a DXF file from its entities, the way CAD programs write it */
const dxf = (...entities: string[][]) =>
  ["0", "SECTION", "2", "ENTITIES", ...entities.flat(), "0", "ENDSEC", "0", "EOF"].join("\n");
const lw = (pts: number[][], closed = true, bulges: Record<number, number> = {}) =>
  ["0", "LWPOLYLINE", "90", String(pts.length), "70", closed ? "1" : "0", ...pts.flatMap(([x, y], i) => ["10", String(x), "20", String(y), ...(bulges[i] !== undefined ? ["42", String(bulges[i])] : [])])];
const line = (x1: number, y1: number, x2: number, y2: number) => ["0", "LINE", "10", String(x1), "20", String(y1), "11", String(x2), "21", String(y2)];
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => ["0", "ARC", "10", String(cx), "20", String(cy), "40", String(r), "50", String(a0), "51", String(a1)];
const circle = (cx: number, cy: number, r: number) => ["0", "CIRCLE", "10", String(cx), "20", String(cy), "40", String(r)];

const svg = (body: string) => `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${body}</svg>`;

const box = (pts: [number, number][]) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};

describe("reading SVG", () => {
  it("reads a path with lines, curves and arcs, absolute and relative", () => {
    const [c] = pathContours("M10 10 L110 10 q20 0 20 20 V90 A20 20 0 0 1 110 110 H30 c-11 0 -20 -9 -20 -20 Z");
    expect(c.closed).toBe(true);
    const b = box(c.pts);
    expect(b.w).toBeCloseTo(120, 0);
    expect(b.h).toBeCloseTo(100, 0);
  });
  it("reads arc flags written without spaces", () => {
    const [c] = pathContours("M0 0a5 5 0 1110 0z");
    expect(c.closed).toBe(true);
    expect(box(c.pts).w).toBeCloseTo(10, 1);
  });
  it("reads rect, circle, ellipse, polygon, and applies transforms of the element and its groups", () => {
    const cs = parseSvg(svg(`<g transform="translate(100 0) scale(2)"><rect x="0" y="0" width="10" height="20"/></g>
      <circle cx="50" cy="50" r="5"/><ellipse cx="0" cy="0" rx="4" ry="2" transform="rotate(90)"/><polygon points="0,0 10,0 5,8"/>`));
    expect(cs).toHaveLength(4);
    expect(box(cs[0].pts)).toEqual({ w: 20, h: 40 });
    expect(Math.min(...cs[0].pts.map((p) => p[0]))).toBe(100);
    expect(box(cs[2].pts).w).toBeCloseTo(4, 5);
    expect(box(cs[2].pts).h).toBeCloseTo(8, 5);
  });
  it("leaves out what is not drawn: definitions, comments and hidden parts", () => {
    const cs = parseSvg(svg(`<defs><rect width="5" height="5"/></defs><!-- <rect width="9" height="9"/> --><rect width="5" height="5" style="display:none"/><rect width="7" height="3"/>`));
    expect(cs).toHaveLength(1);
    expect(box(cs[0].pts)).toEqual({ w: 7, h: 3 });
  });
});

describe("reading DXF", () => {
  it("reads a closed LWPOLYLINE, with a bulge turned into an arc, y turned down", () => {
    // a 100 x 50 rectangle whose top edge is a half circle (bulge 1)
    const [c] = parseDxf(dxf(lw([[0, 0], [100, 0], [100, 50], [0, 50]], true, { 2: 1 })));
    expect(c.closed).toBe(true);
    const b = box(c.pts);
    expect(b.w).toBeCloseTo(100, 3);
    expect(b.h).toBeCloseTo(100, 1);
  });
  it("chains loose LINEs and ARCs into one loop", () => {
    const cs = parseDxf(dxf(line(0, 0, 100, 0), line(100, 0, 100, 60), arc(50, 60, 50, 0, 180), line(0, 60, 0, 0)));
    expect(cs.every((c) => !c.closed)).toBe(true);
    const loops = chain(cs);
    expect(loops).toHaveLength(1);
    expect(loops[0].closed).toBe(true);
    expect(box(loops[0].pts).h).toBeCloseTo(110, 1);
  });
  it("reads a POLYLINE with its VERTEX entities, a CIRCLE and a SPLINE", () => {
    const poly = ["0", "POLYLINE", "70", "1", "0", "VERTEX", "10", "0", "20", "0", "0", "VERTEX", "10", "30", "20", "0", "0", "VERTEX", "10", "30", "20", "30", "0", "SEQEND"];
    // a closed cubic spline: its ends meet
    const spline = ["0", "SPLINE", "70", "1", "71", "3", ...[0, 0, 0, 0, 1, 2, 2, 2, 2].flatMap((k) => ["40", String(k)]),
      ...[[0, 0], [10, 20], [30, 20], [40, 0], [0, 0]].flatMap(([x, y]) => ["10", String(x), "20", String(y)])];
    const cs = parseDxf(dxf(poly, circle(5, 5, 2), spline));
    expect(cs).toHaveLength(3);
    expect(cs[0].closed && cs[1].closed && cs[2].closed).toBe(true);
    expect(box(cs[1].pts).w).toBeCloseTo(4, 3);
    expect(box(cs[2].pts).w).toBeGreaterThan(20);
  });
  it("is not fooled by something that is not a DXF", () => {
    expect(parseDxf("hello\nworld\n")).toEqual([]);
    expect(readDesign("notes.txt", "just words")).toBeNull();
  });
});

describe("checking the design", () => {
  const square: Contour = { pts: [[0, 0], [100, 0], [100, 100], [0, 100]], closed: true };
  it("takes one closed outline", () => {
    const r = outerContour([square]);
    expect(r.ok).toBe(true);
  });
  it("refuses an outline that is not closed", () => {
    const r = outerContour([{ pts: [[0, 0], [100, 0], [100, 100], [0, 100]], closed: false }]);
    expect(r).toEqual({ ok: false, problem: { code: "open", detail: 1 } });
  });
  it("refuses several separate pieces", () => {
    const other: Contour = { pts: [[200, 0], [300, 0], [300, 100], [200, 100]], closed: true };
    expect(outerContour([square, other])).toEqual({ ok: false, problem: { code: "pieces", detail: 2 } });
  });
  it("keeps the outer outline when another lies inside it", () => {
    const hole: Contour = { pts: [[40, 40], [60, 40], [60, 60], [40, 60]], closed: true };
    const r = outerContour([hole, square]);
    expect(r.ok && box(r.pts).w).toBe(100);
  });
  it("refuses an outline that crosses itself", () => {
    const bow: Contour = { pts: [[0, 0], [100, 100], [100, 0], [0, 60]], closed: true };
    expect(outerContour([bow])).toEqual({ ok: false, problem: { code: "crossing" } });
    expect(selfCrosses(square.pts)).toBe(false);
  });
  it("refuses an empty file", () => {
    expect(outerContour(parseSvg(svg("")))).toEqual({ ok: false, problem: { code: "empty" } });
  });
  /** a square comb 300 units across: slots `slot` wide, 100 deep */
  const comb = (slot: number): Contour => {
    const pts: [number, number][] = [[0, 0]];
    for (let i = 0; i < 10; i++) pts.push([i * 30 + 15 - slot / 2, 0], [i * 30 + 15 - slot / 2, 100], [i * 30 + 15 + slot / 2, 100], [i * 30 + 15 + slot / 2, 0]);
    pts.push([300, 0], [300, 300], [0, 300]);
    return { pts, closed: true };
  };
  it("smooths inside curves too tight for the bit at the size asked, and keeps that size", () => {
    // 4 mm slots at 30 cm: the bit cannot reach their bottoms, so they are filled
    const r = makeShape([comb(4)], 30, LIMITS);
    expect(r.ok && r.width).toBe(30);
    expect(r.ok && r.widened).toBe(null);
    expect(r.ok && r.smoothed.length).toBe(10);
    if (r.ok) expect(tightestInside(r.shape.mm, r.width * 10)).toBeGreaterThanOrEqual(BIT_RADIUS_MM);
  });
  it("fills even a slot too narrow for the bit at any size, rather than refusing it", () => {
    const r = makeShape([comb(0.5)], 30, LIMITS);
    expect(r.ok).toBe(true);
    // every slot filled: the square is left
    if (r.ok) expect(Math.abs(signedArea(r.shape.mm))).toBeCloseTo(300 * 300, -3);
  });
  it("refuses a design whose proportions fit no allowed size", () => {
    const thin: Contour = { pts: [[0, 0], [1000, 0], [1000, 10], [0, 10]], closed: true };
    const r = makeShape([thin], 80, LIMITS);
    expect(!r.ok && r.problem.code).toBe("size");
  });
  it("moves the width into what the design allows", () => {
    // twice as tall as wide: at most 100 cm wide for a 200 cm height
    const tall: Contour = { pts: [[0, 0], [50, 0], [50, 100], [0, 100]], closed: true };
    const r = makeShape([tall], 140, LIMITS);
    expect(r.ok && r.width).toBe(100);
    expect(r.ok && r.widened).toBe("size");
    expect(widthRange(r.ok ? r.shape : { mm: [] }, LIMITS)).toEqual([30, 100]);
  });
});

describe("fixing a file before it is used", () => {
  const sq = (x: number, y: number, d: number): Contour => ({ pts: [[x, y], [x + d, y], [x + d, y + d], [x, y + d]], closed: true });
  it("closes a small gap, and says so", () => {
    // a square whose last side stops 2 units short of the start: 2 % of its size
    const r = readOutlines([{ pts: [[0, 2], [0, 100], [100, 100], [100, 0], [2, 0]], closed: false }]);
    expect(r.ok && r.outlines).toHaveLength(1);
    expect(r.ok && r.fixes.gaps).toBe(1);
  });
  it("joins two pieces a little apart into one outline", () => {
    const r = readOutlines([{ pts: [[0, 0], [100, 0], [100, 100]], closed: false }, { pts: [[98, 100], [0, 100], [0, 2]], closed: false }]);
    expect(r.ok && r.fixes.gaps).toBe(2);
    expect(r.ok && Math.abs(signedArea(r.outlines[0]))).toBeGreaterThan(9500);
  });
  it("still refuses a gap too wide to guess", () => {
    // the ends are 100 * GAP + 5 apart on each axis
    const d = 100 * GAP + 5;
    expect(readOutlines([{ pts: [[0, d], [0, 100], [100, 100], [100, 0], [d, 0]], closed: false }])).toEqual({ ok: false, problem: { code: "open", detail: 1 } });
  });
  it("ignores specks, and counts them", () => {
    const r = readOutlines([sq(0, 0, 100), sq(150, 150, 1), { pts: [[-20, -20], [-19, -20]], closed: false }]);
    expect(r.ok && r.outlines).toHaveLength(1);
    expect(r.ok && r.fixes.specks).toBe(2);
  });
  it("offers each separate shape, largest first, for the client to pick", () => {
    const r = readOutlines([sq(0, 0, 50), sq(100, 0, 100)]);
    expect(r.ok && r.outlines.map((o) => Math.abs(signedArea(o)))).toEqual([10000, 2500]);
    const made = r.ok ? shapeFrom(r.outlines[1], 60, LIMITS) : null;
    expect(made?.ok && aspectOf(made.shape)).toBe(1);
  });
  it("leaves out a shape that crosses itself when another can be used", () => {
    const bow: Contour = { pts: [[200, 0], [300, 100], [300, 0], [200, 60]], closed: true };
    const r = readOutlines([sq(0, 0, 100), bow]);
    expect(r.ok && r.outlines).toHaveLength(1);
  });
  it("fills the notches the bit cannot reach and reports each place, as the outline was before", () => {
    // a 2 mm notch, 20 mm deep, in a 400 mm square
    const mm: [number, number][] = [[-200, -200], [-1, -200], [-1, -180], [1, -180], [1, -200], [200, -200], [200, 200], [-200, 200]];
    const r = smoothInside(mm, 400);
    expect(tightestInside(r.mm, 400)).toBeGreaterThanOrEqual(BIT_RADIUS_MM);
    expect(r.mm).toEqual([[-200, -200], [-1, -200], [1, -200], [200, -200], [200, 200], [-200, 200]]);
    expect(r.smoothed).toEqual([[[-1, -200], [-1, -180], [1, -180], [1, -200]]]);
  });
  it("leaves an outline the bit can follow as it is", () => {
    const mm: [number, number][] = [[-200, -200], [200, -200], [200, 200], [-200, 200]];
    expect(smoothInside(mm, 400)).toEqual({ mm, smoothed: [] });
  });
  it("gives the outline read, in the kept outline's millimetres, for the preview", () => {
    const r = makeShape([sq(0, 0, 100)], 50, LIMITS);
    expect(r.ok && r.read.map(([x, y]) => [Math.abs(x), Math.abs(y)])).toEqual(Array(4).fill([250, 250]));
  });
});

describe("the kept design", () => {
  const heart = parseSvg(svg(`<path d="M100 180 C 40 130 0 100 0 60 C 0 25 25 0 55 0 C 75 0 92 12 100 30 C 108 12 125 0 145 0 C 175 0 200 25 200 60 C 200 100 160 130 100 180 Z"/>`));
  it("keeps at most 48 corners, in whole mm, at the chosen width, clockwise from the top", () => {
    const r = makeShape(heart, 80, LIMITS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.shape.mm.length).toBeLessThanOrEqual(MAX_POINTS);
    expect(r.shape.mm.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y))).toBe(true);
    expect(box(r.shape.mm).w).toBeCloseTo(800, -1);
    expect(signedArea(r.shape.mm)).toBeGreaterThan(0);
    expect(aspectOf(r.shape)).toBeCloseTo(0.9, 1);
  });
  it("keeps every inside curve within the bit's reach at the kept size", () => {
    const r = makeShape(heart, 30, LIMITS);
    expect(r.ok).toBe(true);
    if (r.ok) expect(tightestInside(r.shape.mm, r.width * 10)).toBeGreaterThanOrEqual(BIT_RADIUS_MM);
  });
  it("simplifies but keeps the corners that matter", () => {
    const dense: [number, number][] = [];
    for (let i = 0; i < 400; i++) { const a = (i / 400) * Math.PI * 2; dense.push([Math.cos(a) * 100, Math.sin(a) * 100]); }
    const few = simplify(dense, 48);
    expect(few).toHaveLength(48);
    expect(box(few).w).toBeGreaterThan(198);
    // a square drawn with points along its edges comes back as its four corners
    const sq: [number, number][] = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100], [50, 100], [0, 100], [0, 50]];
    expect(simplify(sq, 48)).toHaveLength(4);
  });
  it("draws a curve smooth between gentle corners, not as facets", () => {
    const ring: [number, number][] = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.cos(a) * 500, Math.sin(a) * 500]; });
    const pts = customPoints({ mm: ring }, 1, 1, 240);
    // every point of the drawn curve lies close to the true circle, not on the chords' midpoints
    const off = Math.max(...pts.map(([x, y]) => Math.abs(Math.hypot(x, y) - 0.5)));
    expect(off).toBeLessThan(0.5 * (1 - Math.cos(Math.PI / 24)) / 3);
  });
  it("draws the outline with its corners kept, at any number of points", () => {
    const shape = { mm: toMillimetres([[0, 0], [100, 0], [100, 50], [0, 50]], 1000) };
    const pts = customPoints(shape, 2, 1, 96);
    expect(pts).toHaveLength(96);
    for (const corner of [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]]) expect(pts.some((p) => Math.hypot(p[0] - corner[0], p[1] - corner[1]) < 1e-9)).toBe(true);
  });
});

// Drawing by hand was removed (CON-68), but links and saved designs made with it still hold the
// drawn shape as points. This one is an egg drawn before the removal: it must keep opening as it was.
const DRAWN_P = "__9c_icAYP5NAGr-cAB6_poAl_6-ALr-1QDX_vQANP8OAZT_GQHE_ywBJQAsATEAJQFiABgBngAHAc0A8wD6ANkAJAHCAEIBsQBUAZUAbQF2AIMBUwCUAS4AnwEGAKQB6_-jAcT_mwGf_44Bfv96AVf_WgE2_zYBGf8NAQL_4QDw_rMA4_6EANr-UwDU_hYA1P7k_9j-s__h_oL_7_5T_wD_Jf8W__n-Mv_P_lv_of55_4n-pf9w_sr_Y_7k_17-";
describe("a shape drawn by hand before CON-68", () => {
  it("still opens from its link, point for point", () => {
    const shape = decodeShape(DRAWN_P);
    expect(shape?.mm).toHaveLength(48);
    expect(shape?.mm.slice(0, 3)).toEqual([[-1,  -420],  [39,  -416],  [77,  -406]]);
    expect(encodeShape(shape!)).toBe(DRAWN_P);
    expect(makeShape([{ pts: shape!.mm, closed: true }], 60, LIMITS).ok).toBe(true);
  });
});

describe("the link", () => {
  it("round-trips a design exactly", () => {
    const r = makeShape(parseSvg(svg(`<path d="M10 10 L190 10 L190 150 Q100 200 10 150 Z"/>`)), 90, LIMITS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const text = encodeShape(r.shape);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeShape(text)).toEqual(r.shape);
  });
  it("stays short: 48 corners fit in 256 characters", () => {
    const mm: [number, number][] = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [Math.round(Math.cos(a) * 700) || 0, Math.round(Math.sin(a) * 1000) || 0]; });
    const text = encodeShape({ mm });
    expect(text.length).toBeLessThanOrEqual(256);
    expect(decodeShape(text)).toEqual({ mm });
  });
  it("refuses anything that is not a usable design", () => {
    for (const bad of [null, "", "!!!", "AAAA", "A".repeat(500), encodeShape({ mm: [[0, 0], [100, 100], [100, 0], [0, 100]] })]) expect(decodeShape(bad)).toBeNull();
  });
});

describe("the fixture files the browser test uploads", () => {
  const read = (name: string) => readDesign(name, readFileSync(join(__dirname, "../scripts/e2e/fixtures", name), "utf8"));
  const result = (name: string) => { const c = read(name); return c ? makeShape(c, 80, LIMITS) : null; };
  it("takes the heart (SVG) and the arch drawn as lines and an arc (DXF)", () => {
    const heart = result("heart.svg");
    expect(heart?.ok).toBe(true);
    const arch = result("arch.dxf");
    expect(arch?.ok).toBe(true);
    if (arch?.ok) expect(aspectOf(arch.shape)).toBeCloseTo(1.5, 1);
  });
  it("gives one clear reason for each file that cannot be made", () => {
    expect(result("open.svg")).toEqual({ ok: false, problem: { code: "open", detail: 1 } });
    expect(result("pieces.svg")).toEqual({ ok: false, problem: { code: "pieces", detail: 2 } });
    expect(result("crossing.svg")).toEqual({ ok: false, problem: { code: "crossing" } });
    expect(read("notes.txt")).toBeNull();
  });
  it("offers both pieces of the two-piece file, and fixes the broken one", () => {
    const pieces = readOutlines(read("pieces.svg")!);
    expect(pieces.ok && pieces.outlines).toHaveLength(2);
    const broken = readOutlines(read("broken.svg")!);
    expect(broken.ok && broken.fixes).toEqual({ gaps: 1, specks: 1 });
    const made = broken.ok ? shapeFrom(broken.outlines[0], 60, LIMITS) : null;
    expect(made?.ok && made.smoothed.length).toBe(1);
  });
});
