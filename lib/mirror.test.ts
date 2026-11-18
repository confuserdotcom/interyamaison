import { describe, expect, it } from "vitest";
import {
  DEFAULT_SPEC, LIMITS, type MirrorSpec, ROW_GAP, area, centres, enterRoom, fromQuery, heightRange, measure,
  normalize, offset, outline, perimeter, rowWidth, slideRange, toQuery,
} from "./mirror";
import { ROOMS, ROOM_SIZE, roomIds } from "./rooms";
import { shapeIds } from "./site";
import { makeShape, parseSvg } from "./customOutline";

const spec = (patch: Partial<MirrorSpec> = {}): MirrorSpec => ({ ...DEFAULT_SPEC, ...patch });

describe("outline", () => {
  it("fills exactly the requested box, in metres", () => {
    for (const shape of shapeIds) {
      const pts = outline(shape, 80, 160);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      expect(Math.max(...xs) - Math.min(...xs), shape).toBeCloseTo(0.8, 2);
      expect(Math.max(...ys) - Math.min(...ys), shape).toBeCloseTo(1.6, 2);
    }
  });

  it("points up: an arch is round at the top and flat at the bottom", () => {
    const pts = outline("arch", 80, 160);
    const top = pts.filter((p) => p[1] > 0.79), bottom = pts.filter((p) => p[1] < -0.79);
    expect(bottom.length).toBeGreaterThan(top.length);
  });
});

describe("area and perimeter", () => {
  it("match a circle", () => {
    const pts = outline("round", 100, 100);
    expect(area(pts)).toBeCloseTo(Math.PI / 4, 2);
    expect(perimeter(pts)).toBeCloseTo(Math.PI, 2);
  });
  it("match a rectangle, minus its rounded corners", () => {
    const a = area(outline("rect", 100, 200));
    expect(a).toBeGreaterThan(1.99);
    expect(a).toBeLessThanOrEqual(2);
  });
});

describe("offset", () => {
  it("grows a circle by the distance asked", () => {
    for (const [x, y] of offset(outline("round", 100, 100), 0.1)) expect(Math.hypot(x, y)).toBeCloseTo(0.6, 3);
  });
  it("shrinks with a negative distance", () => {
    expect(area(offset(outline("oval", 80, 120), -0.02))).toBeLessThan(area(outline("oval", 80, 120)));
  });
});

describe("measure", () => {
  it("weighs a 1 m² sheet of 5 mm glass at 12.5 kg, plus its frame", () => {
    const { glassArea, weightKg } = measure(spec({ shape: "rect", width: 100, height: 100, frame: "oak" }));
    expect(glassArea).toBeCloseTo(1, 2);
    expect(weightKg).toBeGreaterThan(12.4);
    expect(weightKg).toBeLessThan(16);
  });
  it("is heavier in brass than in oak, with a wider frame, and when larger", () => {
    const oak = measure(spec({ frame: "oak" })).weightKg;
    expect(measure(spec({ frame: "brass" })).weightKg).toBeGreaterThan(oak);
    expect(measure(spec({ frame: "oak", thickness: "wide" })).weightKg).toBeGreaterThan(oak);
    expect(measure(spec({ frame: "oak", width: 120, height: 200 })).weightKg).toBeGreaterThan(oak);
  });
  it("counts glass only when there is no frame", () => {
    const { glassArea, weightKg } = measure(spec({ frame: "none" }));
    expect(weightKg).toBeCloseTo(glassArea * 12.5, 6);
  });
  it("multiplies by the number of mirrors", () => {
    const m = measure(spec({ qty: 3 }));
    expect(m.totalKg).toBeCloseTo(m.weightKg * 3, 6);
  });
});

describe("normalize", () => {
  it("keeps sizes inside the limits and on the 5 cm step", () => {
    const s = normalize(spec({ shape: "rect", width: 999, height: 3 }));
    expect(s.width).toBe(LIMITS.width[1]);
    expect(s.height).toBe(LIMITS.height[0]);
    expect(normalize(spec({ shape: "rect", width: 83 })).width).toBe(85);
  });
  it("makes round shapes as tall as they are wide", () => {
    expect(normalize(spec({ shape: "round", width: 90, height: 40 })).height).toBe(90);
  });
  it("never lets an arch be flatter than its half circle", () => {
    expect(normalize(spec({ shape: "arch", width: 120, height: 30 })).height).toBeGreaterThan(60);
  });
  it("puts a floor mirror on the floor", () => {
    expect(normalize(spec({ mount: "floor", y: 120 })).y).toBe(0);
  });
});

describe("placement on the wall", () => {
  it("keeps a hung mirror above the furniture and under the ceiling, in every room", () => {
    for (const room of roomIds) {
      for (const y of [-500, 0, 150, 900]) {
        const s = normalize(spec({ room, shape: "rect", width: 60, height: 100, y }));
        expect(s.y, room).toBeGreaterThanOrEqual(ROOMS[room].surface + 5);
        expect(s.y + s.height, room).toBeLessThan(ROOM_SIZE.height);
      }
    }
  });
  it("lets a mirror too tall for the gap come down, but never through the ceiling or the floor", () => {
    const s = normalize(spec({ room: "bath", shape: "rect", width: 60, height: 200, y: 150 }));
    expect(s.y + s.height).toBeLessThan(ROOM_SIZE.height);
    expect(s.y).toBeGreaterThan(0);
    const [low, high] = heightRange(s);
    expect(low).toBeLessThanOrEqual(high);
  });
  it("keeps the whole row on the wall", () => {
    for (const x of [-9999, 9999]) {
      const s = normalize(spec({ shape: "rect", width: 100, height: 100, qty: 3, x }));
      const xs = centres(s);
      expect(Math.min(...xs) - s.width / 2).toBeGreaterThan(-ROOM_SIZE.width / 2);
      expect(Math.max(...xs) + s.width / 2).toBeLessThan(ROOM_SIZE.width / 2);
    }
  });
  it("drops mirrors from a row that cannot fit", () => {
    const s = normalize(spec({ shape: "rect", width: 140, height: 100, qty: 4 }));
    expect(s.qty).toBeLessThan(4);
    expect(rowWidth(s)).toBeLessThan(ROOM_SIZE.width);
    expect(slideRange(s)).toBeGreaterThanOrEqual(0);
  });
  it("spaces a row evenly around its centre", () => {
    expect(centres({ x: 10, width: 60, qty: 3 })).toEqual([10 - 60 - ROW_GAP, 10, 10 + 60 + ROW_GAP]);
    expect(centres({ x: -20, width: 60, qty: 1 })).toEqual([-20]);
  });
  it("moves into a room with that room's wall, mounting and usual height", () => {
    const s = enterRoom(spec({ x: 120, wall: "charcoal" }), "bath");
    expect(s).toMatchObject({ room: "bath", wall: "mist", mount: "wall", x: 0, y: ROOMS.bath.y });
    expect(enterRoom(spec(), "shop")).toMatchObject({ mount: "floor", y: 0 });
  });
});

describe("your wall size", () => {
  const WALLS_TO_TRY = [
    { wallW: 150, wallH: 220, name: "narrow 150 x 220" },
    { wallW: 800, wallH: 400, name: "wide 800 x 400" },
    { wallW: 150, wallH: 200, name: "smallest 150 x 200" },
  ];
  it("re-checks every limit on a narrow wall and a wide one", () => {
    for (const { wallW, wallH, name } of WALLS_TO_TRY)
      for (const room of roomIds)
        for (const shape of shapeIds)
          for (const mount of ["wall", "floor"] as const)
            for (const [width, height] of [[30, 30], [80, 160], [140, 200]])
              for (const qty of [1, 4])
                for (const x of [-9999, 0, 9999])
                  for (const y of [-500, 900]) {
                    const s = normalize(spec({ room, shape, mount, width, height, qty, x, y, wallW, wallH }));
                    const at = `${name} ${room} ${shape} ${mount} ${width}x${height} q${qty} x${x} y${y}`;
                    expect([s.wallW, s.wallH], at).toEqual([wallW, wallH]);
                    // under the ceiling, with its margin, and off the floor
                    expect(s.y + s.height, at).toBeLessThanOrEqual(wallH - 10);
                    expect(s.y, at).toBeGreaterThanOrEqual(0);
                    // the whole row on the wall, clear of both ends
                    const xs = centres(s);
                    expect(Math.min(...xs) - s.width / 2, at).toBeGreaterThanOrEqual(-wallW / 2 + 10);
                    expect(Math.max(...xs) + s.width / 2, at).toBeLessThanOrEqual(wallW / 2 - 10);
                    expect(rowWidth(s), at).toBeLessThanOrEqual(wallW - 20);
                    expect(slideRange(s), at).toBeGreaterThanOrEqual(0);
                    const [low, high] = heightRange(s);
                    expect(low, at).toBeLessThanOrEqual(high);
                    // still the shape it says
                    if (shape === "round" || shape === "sun") expect(s.height, at).toBe(s.width);
                    if (shape === "arch") expect(s.height, at).toBeGreaterThan(s.width / 2);
                    // normalizing again changes nothing
                    expect(normalize(s), at).toEqual(s);
                  }
  });
  it("keeps any mirror valid when the wall shrinks under it", () => {
    const big = normalize(spec({ shape: "rect", width: 140, height: 200, qty: 3, x: 200, y: 90 }));
    const s = normalize({ ...big, wallW: 150, wallH: 200 });
    expect(s.width).toBeLessThanOrEqual(130);
    expect(s.height).toBeLessThanOrEqual(185);
    expect(s.qty).toBe(1);
    expect(s.x).toBe(slideRange(s));
    expect(s.y + s.height).toBeLessThanOrEqual(190);
  });
  it("lets a long wall take a longer row", () => {
    const row = { shape: "rect" as const, width: 140, height: 100, qty: 4 };
    expect(normalize(spec(row)).qty).toBeLessThan(4);
    expect(normalize(spec({ ...row, wallW: 800 })).qty).toBe(4);
  });
  it("keeps the wall size in bounds and on 5 cm steps", () => {
    expect(normalize(spec({ wallW: 20, wallH: 9000 }))).toMatchObject({ wallW: 150, wallH: 400 });
    expect(normalize(spec({ wallW: 433, wallH: 251 }))).toMatchObject({ wallW: 435, wallH: 250 });
    expect(normalize(spec({ wallW: NaN, wallH: Infinity }))).toMatchObject({ wallW: 600, wallH: 300 });
  });
  it("travels in the link only when it is not the usual wall", () => {
    expect(toQuery(DEFAULT_SPEC)).not.toMatch(/ww=|wh=/);
    const s = normalize(spec({ wallW: 250, wallH: 240 }));
    expect(toQuery(s)).toMatch(/ww=250/);
    expect(toQuery(s)).toMatch(/wh=240/);
    expect(fromQuery(new URLSearchParams(toQuery(s)))).toEqual(s);
    expect(fromQuery(new URLSearchParams("ww=abc&wh=-3"))).toMatchObject({ wallW: 600, wallH: 200 });
  });
});

describe("your own design", () => {
  const svg = `<svg viewBox="0 0 200 200"><path d="M100 180 C 40 130 0 100 0 60 C 0 25 25 0 55 0 C 75 0 92 12 100 30 C 108 12 125 0 145 0 C 175 0 200 25 200 60 C 200 100 160 130 100 180 Z"/></svg>`;
  const made = makeShape(parseSvg(svg), 80, { width: LIMITS.width, height: LIMITS.height });
  if (!made.ok) throw new Error("the heart should be made");
  const heart = normalize(spec({ shape: "custom", custom: made.shape, width: made.width }));
  it("keeps the design's proportions: the height follows the width", () => {
    expect(heart.width).toBe(80);
    expect(heart.height).toBe(72);
    const wider = normalize({ ...heart, width: 120, height: 10 });
    expect(wider.height).toBe(108);
  });
  it("travels in the link as p and comes back the same", () => {
    const q = toQuery(heart);
    expect(q).toMatch(/[?&]?p=[A-Za-z0-9_-]+/);
    expect(fromQuery(new URLSearchParams(q))).toEqual(heart);
  });
  it("falls back to the usual shape when the link's design is missing or broken", () => {
    expect(fromQuery(new URLSearchParams("s=custom")).shape).toBe(DEFAULT_SPEC.shape);
    expect(fromQuery(new URLSearchParams("s=custom&p=@@@")).shape).toBe(DEFAULT_SPEC.shape);
  });
  it("is measured and weighed like any mirror, from its own outline", () => {
    const m = measure(heart);
    // a heart covers less than its box
    expect(m.glassArea).toBeGreaterThan(0.25 * 0.8 * 0.72);
    expect(m.glassArea).toBeLessThan(0.8 * 0.72);
    expect(m.weightKg).toBeGreaterThan(0);
  });
  it("draws its own outline, at the size asked, not a rectangle", () => {
    const pts = outline("custom", heart.width, heart.height, 96, heart.custom);
    expect(pts).toHaveLength(96);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.8, 2);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.72, 2);
    expect(area(pts)).toBeCloseTo(measure(heart).glassArea, 1);
  });
  it("stays on the wall and within its size on a small wall", () => {
    const small = normalize({ ...heart, width: 140, wallW: 150, wallH: 200 });
    expect(small.width).toBeLessThanOrEqual(130);
    expect(small.height).toBeLessThanOrEqual(185);
    expect(small.y + small.height).toBeLessThanOrEqual(190);
  });
  it("is kept when another shape is picked, so it can be picked again", () => {
    const arch = normalize({ ...heart, shape: "arch" });
    expect(arch.custom).toEqual(heart.custom);
    expect(toQuery(arch)).not.toMatch(/p=/);
  });
});

describe("links", () => {
  it("round-trip a configuration", () => {
    const s = normalize({
      room: "salon", wall: "sage", shape: "oval", width: 70, height: 120, frame: "none", thickness: "wide", glass: "bronze",
      bevel: true, led: "front", tone: "cool", antifog: true, mount: "wall", x: -45, y: 110, qty: 3, wallW: 420, wallH: 260, custom: null,
    });
    expect(fromQuery(new URLSearchParams(toQuery(s)))).toEqual(s);
  });
  it("fall back to safe values on anything invalid", () => {
    const junk = "r=moon&c=pink&s=<script>&w=abc&h=&f=gold&t=huge&l=laser&k=green&m=ceiling&x=NaN&y=Infinity&q=99&b=yes";
    expect(fromQuery(new URLSearchParams(junk))).toEqual({ ...DEFAULT_SPEC, qty: LIMITS.qty[1] });
    expect(fromQuery(new URLSearchParams(""))).toEqual(DEFAULT_SPEC);
  });
  it("use the room's own defaults when the link only names a room", () => {
    expect(fromQuery(new URLSearchParams("r=bath"))).toMatchObject({ wall: "mist", y: ROOMS.bath.y });
  });
});
