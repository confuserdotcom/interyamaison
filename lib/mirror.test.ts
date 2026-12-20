import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import {
  SPACERS, isOpen, spacerCount, spacerPoints,
  DEFAULT_SPEC, LIMITS, type MirrorSpec, ROW_GAP, area, centres, enterRoom, floorStand, fromQuery, heightRange, measure, placement,
  normalize, offset, outline, perimeter, rowWidth, setSize, slideRange, splitSet, spots, toQuery,
  frameFit, frameOutlineIds, glassSize, hasPanel, outerOutline, withOutline,
} from "./mirror";
import { ROOMS, ROOM_SIZE, roomIds } from "./rooms";
import { shapeIds } from "./site";
import { makeShape, parseSvg } from "./customOutline";
import { furnitureOf, wallOf } from "./placement";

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

  it("a capsule has straight sides and fully round ends, upright or lying (CON-158)", () => {
    // 60 × 120: two half circles of 30 cm radius on a 60 × 60 rectangle
    expect(area(outline("capsule", 60, 120))).toBeCloseTo(0.6 * 0.6 + Math.PI * 0.3 * 0.3, 2);
    const side = outline("capsule", 60, 120).filter(([, y]) => Math.abs(y) < 0.29);
    for (const [x] of side) expect(Math.abs(x)).toBeCloseTo(0.3, 3);
    // smooth ends: no facet longer than 2 cm on a 60 cm wide capsule
    const pts = outline("capsule", 60, 120, 240);
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(0.02);
    }
    expect(area(outline("capsule", 120, 60))).toBeCloseTo(area(outline("capsule", 60, 120)), 3);
  });

  it("a wavy mirror looks like the atelier's Vague: deep waves on the long sides, soft short sides (CON-158)", () => {
    const pts = outline("wavy", 70, 170, 480);
    expect(outline("wavy", 70, 170, 480)).toEqual(pts);
    // the long side: six troughs, crest to trough about 8 cm on a 70 cm mirror
    const side = pts.filter(([x, y]) => x > 0 && Math.abs(y) < 0.7).sort((a, b) => a[1] - b[1]);
    const xs = side.map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.07);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.09);
    const troughs = side.slice(1, -1).filter(([x], i) => x < side[i][0] && x <= side[i + 2][0] && x < 0.33).length;
    expect(troughs).toBeGreaterThanOrEqual(5);
    // the short side is one soft curve: its height goes one way, then the other, never back and forth
    const top = pts.filter(([x, y]) => y > 0.8 && Math.abs(x) < 0.25).sort((a, b) => a[0] - b[0]);
    const turns = top.slice(1, -1).filter(([, y], i) => (y - top[i][1]) * (top[i + 2][1] - y) < 0).length;
    expect(turns).toBeLessThanOrEqual(1);
    // the same on the left and the right
    for (const [x, y] of pts.filter((_, i) => i % 40 === 0)) expect(pts.some(([u, v]) => Math.hypot(u + x, v - y) < 0.01)).toBe(true);
    // a fair outline that never crosses itself
    expect(area(pts)).toBeGreaterThan(0.7 * 1.7 * 0.8);
  });

  it("a wavy mirror lying down has its waves along the top and bottom (CON-158)", () => {
    const pts = outline("wavy", 170, 70, 480);
    const xs = pts.map(([x]) => x), ys = pts.map(([, y]) => y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1.7, 2);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.7, 2);
    // it starts at the top centre, like every shape
    expect(Math.abs(pts[0][0])).toBeLessThan(0.02);
    expect(pts[0][1]).toBeGreaterThan(0.25);
    const top = pts.filter(([x, y]) => y > 0 && Math.abs(x) < 0.7).map(([, y]) => y);
    expect(Math.max(...top) - Math.min(...top)).toBeGreaterThan(0.07);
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

describe("a floor mirror and the furniture", () => {
  const floor = (o: Partial<MirrorSpec>) => normalize(spec({ mount: "floor", shape: "rect", x: 0, ...o }));
  it("stands on the furniture when the row fits on it and under the ceiling", () => {
    const s = floor({ room: "bedroom", width: 60, height: 120 });
    expect(floorStand(s).at).toBe("on");
    expect(placement(s).base).toBeCloseTo(ROOMS.bedroom.surface / 100, 2);
  });
  it("goes beside the furniture, on the floor, when too tall, too wide or by a basin", () => {
    for (const o of [{ room: "bedroom", width: 60, height: 200, wh: 260 }, { room: "hall", width: 130, height: 160 }, { room: "bath", width: 50, height: 120 }] as const) {
      const s = floor(o);
      const f = furnitureOf(s.room, wallOf(s))!;
      expect(floorStand(s).at, o.room).not.toBe("on");
      expect(placement(s).base, o.room).toBeLessThan(0.05);
      // never through the furniture
      const half = setSize(s).w / 2;
      expect(s.x - half >= f.x + f.w / 2 || s.x + half <= f.x - f.w / 2, o.room).toBe(true);
    }
  });
  it("a full-length mirror stands on the floor beside the furniture, never on it, and shows whole (CON-287)", () => {
    // Vague, as its product link opens it: 70 × 170 in the bedroom, where the dresser would have held it
    const s = floor({ room: "bedroom", shape: "wavy", width: 70, height: 170 });
    const f = furnitureOf("bedroom", wallOf(s))!;
    expect(floorStand(s).at).not.toBe("on");
    expect(placement(s).base).toBeLessThan(0.05);
    const half = setSize(s).w / 2;
    expect(s.x - half >= f.x + f.w / 2 || s.x + half <= f.x - f.w / 2).toBe(true);
    // in every room with furniture, from 150 cm up; the salon's counter is the place for any mirror (CON-127)
    for (const room of roomIds.filter((r) => r !== "salon")) for (const height of [150, 180]) {
      const t = floor({ room, width: 60, height, wh: 320 });
      if (furnitureOf(room, wallOf(t))) expect(floorStand(t).at, `${room} ${height}`).not.toBe("on");
    }
    // a smaller one still stands on the dresser
    expect(floorStand(floor({ room: "bedroom", width: 60, height: 120 })).at).toBe("on");
  });
  it("stays where it is where there is no furniture", () => {
    expect(floor({ room: "shop", width: 60, height: 160, x: 20 }).x).toBe(20);
    expect(placement(floor({ room: "shop", width: 60, height: 160 })).base).toBeLessThan(0.05);
  });
  it("stands on the salon's counter, wherever it is along the wall, never on the floor (CON-127)", () => {
    for (const width of [40, 80, 140]) for (const height of [60, 140, 200]) for (const x of [-300, -40, 0, 40, 300]) for (const ww of [180, 300, 600, 800]) for (const wh of [200, 300]) for (const qty of [1, 3]) {
      const s = floor({ room: "salon", width, height, x, ww, wh, qty });
      const f = furnitureOf("salon", wallOf(s))!;
      const at = `${qty}x ${width}x${height} at ${x} on ${ww}x${wh}`;
      expect(floorStand(s).at, at).toBe("on");
      expect(placement(s).base, at).toBeCloseTo(f.top / 100, 2);
      // the whole row on the counter top, and under the ceiling
      const { w, h } = setSize(s);
      expect(s.x - w / 2, at).toBeGreaterThanOrEqual(f.x - f.w / 2);
      expect(s.x + w / 2, at).toBeLessThanOrEqual(f.x + f.w / 2);
      expect(f.top + h, at).toBeLessThanOrEqual(s.wh - 10);
    }
  });
  it("keeps the size it was given on a counter with room above it", () => {
    const s = floor({ room: "salon", width: 60, height: 160, x: 20 });
    expect([s.width, s.height, s.x]).toEqual([60, 160, 20]);
  });
  it("leaves a hung salon mirror as it was", () => {
    expect(normalize(spec({ room: "salon", mount: "wall", shape: "rect", width: 60, height: 200, wh: 300 })).height).toBe(200);
  });
  it("never ends up in the furniture, whatever the size, room or wall", () => {
    for (const room of roomIds) for (const width of [40, 80, 140]) for (const height of [60, 140, 200]) for (const x of [-200, -40, 0, 40, 200]) for (const ww of [180, 300, 600]) {
      const s = floor({ room, width, height, x, ww });
      const f = furnitureOf(room, wallOf(s));
      if (!f) continue;
      const half = setSize(s).w / 2;
      const clear = s.x - half >= f.x + f.w / 2 || s.x + half <= f.x - f.w / 2;
      // where no side has room for it (a narrow wall), it is the one case left on the floor in front
      if (!clear && floorStand(s).at !== "on") expect(slideRange(s), `${room} ${width}x${height} on ${ww}`).toBeLessThan(f.w / 2 + half + 3);
    }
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

describe("sets", () => {
  const set = (o: Partial<MirrorSpec>) => normalize({ ...DEFAULT_SPEC, width: 50, height: 70, y: 90, ...o });
  it("a row with the default gap sits exactly where centres() puts it", () => {
    const s = set({ qty: 3 });
    expect(spots(s).map((p) => p.x)).toEqual(centres(s));
    expect(spots(s).every((p) => p.dy === 0)).toBe(true);
  });
  it("a column stacks upwards and its height counts against the ceiling", () => {
    const s = set({ qty: 3, arr: "column", gap: 10, y: 250 });
    expect(spots(s).map((p) => p.dy)).toEqual([0, 80, 160]);
    expect(s.y + setSize(s).h).toBeLessThanOrEqual(ROOM_SIZE.height - 10);
  });
  it("drops mirrors a column cannot fit under the ceiling", () => {
    const s = set({ qty: 4, arr: "column", height: 120, gap: 40 });
    expect(s.qty).toBeLessThan(4);
  });
  it("a wider gap spreads a row", () => {
    expect(setSize(set({ qty: 2, gap: 80 })).w).toBe(180);
  });
  it("floor mirrors always stand in a row", () => {
    expect(set({ qty: 2, arr: "grid", mount: "floor" }).arr).toBe("row");
  });
  it("the slide range follows the set's real width", () => {
    const grid = set({ qty: 4, arr: "grid" }), row = set({ qty: 4 });
    expect(slideRange(grid)).toBeGreaterThan(slideRange(row));
  });
});

describe("your wall size", () => {
  const WALLS_TO_TRY = [
    { ww: 150, wh: 220, name: "narrow 150 x 220" },
    { ww: 800, wh: 400, name: "wide 800 x 400" },
    { ww: 150, wh: 200, name: "smallest 150 x 200" },
  ];
  // 4,032 cases a wall, a dozen checks each: checked in plain code and every miss gathered with its
  // case, then one assertion, because 145,000 expect() calls alone took 5 s on a busy machine (CON-315)
  it.each(WALLS_TO_TRY)("re-checks every limit on the $name wall", ({ ww, wh }) => {
    const misses: string[] = [];
    for (const room of roomIds)
      for (const shape of shapeIds)
        for (const mount of ["wall", "floor"] as const)
          for (const [width, height] of [[30, 30], [80, 160], [140, 200]])
            for (const qty of [1, 4])
              for (const x of [-9999, 0, 9999])
                for (const y of [-500, 900]) {
                  const s = normalize(spec({ room, shape, mount, width, height, qty, x, y, ww, wh }));
                  const miss = (what: string, ok: boolean) => { if (!ok) misses.push(`${room} ${shape} ${mount} ${width}x${height} q${qty} x${x} y${y}: ${what}`); };
                  miss(`wall became ${s.ww}x${s.wh}`, s.ww === ww && s.wh === wh);
                  // under the ceiling, with its margin, and off the floor
                  miss(`top at ${s.y + s.height}`, s.y + s.height <= wh - 10);
                  miss(`bottom at ${s.y}`, s.y >= 0);
                  // the whole row on the wall, clear of both ends
                  const xs = centres(s);
                  miss(`left edge at ${Math.min(...xs) - s.width / 2}`, Math.min(...xs) - s.width / 2 >= -ww / 2 + 10);
                  miss(`right edge at ${Math.max(...xs) + s.width / 2}`, Math.max(...xs) + s.width / 2 <= ww / 2 - 10);
                  miss(`row ${rowWidth(s)} wide`, rowWidth(s) <= ww - 20);
                  miss(`slide range ${slideRange(s)}`, slideRange(s) >= 0);
                  const [low, high] = heightRange(s);
                  miss(`height range ${low}..${high}`, low <= high);
                  // still the shape it says
                  if (shape === "round" || shape === "sun") miss(`${s.width}x${s.height} not square`, s.height === s.width);
                  if (shape === "arch") miss(`${s.width}x${s.height} too flat for an arch`, s.height > s.width / 2);
                  // normalizing again changes nothing
                  miss("normalizing again changed it", isDeepStrictEqual(normalize(s), s));
                }
    expect(misses).toEqual([]);
  });
  it("keeps any mirror valid when the wall shrinks under it", () => {
    const big = normalize(spec({ shape: "rect", width: 140, height: 200, qty: 3, x: 200, y: 90 }));
    const s = normalize({ ...big, ww: 150, wh: 200 });
    expect(s.width).toBeLessThanOrEqual(130);
    expect(s.height).toBeLessThanOrEqual(185);
    expect(s.qty).toBe(1);
    expect(s.x).toBe(slideRange(s));
    expect(s.y + s.height).toBeLessThanOrEqual(190);
  });
  it("lets a long wall take a longer row", () => {
    const row = { shape: "rect" as const, width: 140, height: 100, qty: 4 };
    expect(normalize(spec(row)).qty).toBeLessThan(4);
    expect(normalize(spec({ ...row, ww: 800 })).qty).toBe(4);
  });
  it("keeps the wall size in bounds and on 5 cm steps", () => {
    expect(normalize(spec({ ww: 20, wh: 9000 }))).toMatchObject({ ww: 150, wh: 400 });
    expect(normalize(spec({ ww: 433, wh: 251 }))).toMatchObject({ ww: 435, wh: 250 });
    expect(normalize(spec({ ww: NaN, wh: Infinity }))).toMatchObject({ ww: 600, wh: 300 });
  });
  it("travels in the link only when it is not the usual wall", () => {
    expect(toQuery(DEFAULT_SPEC)).not.toMatch(/ww=|wh=/);
    const s = normalize(spec({ ww: 250, wh: 240 }));
    expect(toQuery(s)).toMatch(/ww=250/);
    expect(toQuery(s)).toMatch(/wh=240/);
    expect(fromQuery(new URLSearchParams(toQuery(s)))).toEqual(s);
    expect(fromQuery(new URLSearchParams("ww=abc&wh=-3"))).toMatchObject({ ww: 600, wh: 200 });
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
    const small = normalize({ ...heart, width: 140, ww: 150, wh: 200 });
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
      room: "salon", wall: "sage", floor: "travertine", decor: "lived", style: "riad", shape: "oval", width: 70, height: 120, frame: "none", fo: "follow", pm: 10, fill: "panel", raised: false, double: false, thickness: "wide", glass: "bronze",
      bevel: true, led: "front", tone: "cool", antifog: true, mount: "wall", x: -45, y: 110, qty: 3,
      arr: "gallery", gap: 25, ww: 420, wh: 260, custom: null,
    });
    expect(fromQuery(new URLSearchParams(toQuery(s)))).toEqual(s);
  });
  it("carry the capsule and the wavy outline (CON-158)", () => {
    for (const shape of ["capsule", "wavy"] as const) {
      const s = normalize({ ...DEFAULT_SPEC, shape, width: 60, height: 120 });
      expect(new URLSearchParams(toQuery(s)).get("s")).toBe(shape);
      expect(fromQuery(new URLSearchParams(toQuery(s))).shape).toBe(shape);
    }
  });
  it("leave the wall size out of a link when it is the usual 600 x 300", () => {
    expect(toQuery(DEFAULT_SPEC)).not.toMatch(/ww=|wh=/);
    expect(fromQuery(new URLSearchParams("ww=abc&wh=9999"))).toMatchObject({ ww: 600, wh: 400 });
  });
  it("leave arr and gap out of a link when they are the defaults", () => {
    const q = toQuery(normalize({ ...DEFAULT_SPEC, qty: 2 }));
    expect(q).not.toContain("arr=");
    expect(q).not.toContain("gap=");
  });
  it("carry any wall colour as six hex digits", () => {
    const s = normalize({ ...DEFAULT_SPEC, wall: "#3a5f7d" });
    expect(toQuery(s)).toContain("c=3a5f7d");
    expect(fromQuery(new URLSearchParams(toQuery(s))).wall).toBe("#3a5f7d");
    expect(fromQuery(new URLSearchParams("c=%233A5F7D")).wall).toBe("#3a5f7d");
    expect(fromQuery(new URLSearchParams("c=12345g")).wall).toBe(ROOMS.living.wall);
    expect(fromQuery(new URLSearchParams("c=sage")).wall).toBe("sage");
  });
  it("ignore a bad arrangement or gap", () => {
    const s = fromQuery(new URLSearchParams("q=2&arr=spiral&gap=-9"));
    expect(s.arr).toBe("row");
    expect(s.gap).toBe(LIMITS.gap[0]);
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

describe("the buyer's wall size", () => {
  const narrow = { ww: 150, wh: 220 }, wide = { ww: 800, wh: 400 };
  it("clamps a typed wall to 150-800 x 200-400, to the nearest 5 cm", () => {
    expect(normalize(spec({ ww: 90, wh: 900 }))).toMatchObject({ ww: 150, wh: 400 });
    expect(normalize(spec({ ww: 333, wh: 251 }))).toMatchObject({ ww: 335, wh: 250 });
  });
  it("keeps a mirror narrower than a narrow wall and under its ceiling", () => {
    const s = normalize(spec({ ...narrow, width: 140, height: 200 }));
    expect(s.width).toBeLessThanOrEqual(150 - 20);
    const [, high] = heightRange(s);
    expect(high + s.height).toBeLessThanOrEqual(220 - 10);
  });
  it("drops mirrors of a set that no longer fit a narrow wall", () => {
    expect(normalize(spec({ ...narrow, width: 50, qty: 4 })).qty).toBe(1);
    expect(normalize(spec({ ...wide, width: 50, qty: 4 })).qty).toBe(4);
  });
  it("lets a mirror slide further and hang higher on a wide, tall wall", () => {
    const base = normalize(spec()), big = normalize(spec(wide));
    expect(slideRange(big)).toBeGreaterThan(slideRange(base));
    expect(heightRange(big)[1]).toBe(heightRange(base)[1] + 100);
    expect(slideRange(normalize(spec(narrow)))).toBeLessThan(slideRange(base));
  });
  it("keeps any spec valid after the wall shrinks", () => {
    for (const room of roomIds) {
      const big = normalize(spec({ ...wide, room, mount: ROOMS[room].mount, width: 140, height: 200, x: 300, y: 180, qty: 3 }));
      const s = normalize({ ...big, ...narrow });
      const [low, high] = heightRange(s);
      expect(Math.abs(s.x)).toBeLessThanOrEqual(slideRange(s));
      if (s.mount === "wall") { expect(s.y).toBeGreaterThanOrEqual(low); expect(s.y).toBeLessThanOrEqual(high); }
      expect(setSize(s).w).toBeLessThanOrEqual(150 - 20);
      expect(normalize(s)).toEqual(s);
    }
  });

  it("keeps a floor other than the room's own in the link, and only then", () => {
    expect(toQuery(DEFAULT_SPEC)).not.toMatch(/fl=/);
    const spec = { ...DEFAULT_SPEC, floor: "travertine" as const };
    expect(toQuery(spec)).toMatch(/fl=travertine/);
    expect(fromQuery(new URLSearchParams(toQuery(spec))).floor).toBe("travertine");
    expect(fromQuery(new URLSearchParams("r=bath")).floor).toBe("zellige");
    expect(fromQuery(new URLSearchParams("r=bath&fl=lava")).floor).toBe("zellige");
    expect(enterRoom(spec, "shop").floor).toBe("concrete");
  });

  it("keeps the décor level in the link only when not styled, and from room to room", () => {
    expect(toQuery(DEFAULT_SPEC)).not.toMatch(/dc=/);
    for (const decor of ["bare", "lived"] as const) {
      const spec = { ...DEFAULT_SPEC, decor };
      expect(toQuery(spec)).toMatch(new RegExp(`dc=${decor}`));
      expect(fromQuery(new URLSearchParams(toQuery(spec))).decor).toBe(decor);
      expect(enterRoom(spec, "bath").decor).toBe(decor);
    }
    expect(fromQuery(new URLSearchParams("dc=messy")).decor).toBe("styled");
  });

  it("keeps the style in the link only when not moderne, and from room to room", () => {
    expect(toQuery(DEFAULT_SPEC)).not.toMatch(/st=/);
    for (const style of ["riad", "japandi", "minimal"] as const) {
      const spec = { ...DEFAULT_SPEC, style };
      expect(toQuery(spec)).toMatch(new RegExp(`st=${style}`));
      expect(fromQuery(new URLSearchParams(toQuery(spec))).style).toBe(style);
      expect(enterRoom(spec, "office").style).toBe(style);
    }
    expect(fromQuery(new URLSearchParams("st=baroque")).style).toBe("moderne");
  });
});

describe("a frame with its own outline (CON-71)", () => {
  const framed = (patch: Partial<MirrorSpec> = {}) => normalize(spec({ shape: "round", frame: "oak", fo: "square", pm: 10, width: 90, height: 90, ...patch }));

  it("fits a round glass inside a square panel, the margin away from its edge", () => {
    const s = framed();
    const g = glassSize(s);
    expect(g.w).toBeCloseTo(70, 0);
    expect(g.h).toBeCloseTo(g.w, 5);
    const f = frameFit(s as MirrorSpec & { fo: "square" });
    // every glass point is inside the panel
    const half = 0.45;
    for (const [x, y] of f.glass) expect(Math.abs(x) <= half && Math.abs(y) <= half).toBe(true);
  });

  it("keeps the glass at least 20 cm wide by shrinking the margin", () => {
    const s = framed({ width: 40, height: 40, pm: 40 });
    expect(s.pm).toBe(10);
    expect(glassSize(s).w).toBeGreaterThanOrEqual(19.9);
  });

  it("makes square, round and sun panels as tall as they are wide", () => {
    for (const fo of ["square", "round", "sun"] as const) {
      const s = framed({ fo, width: 90, height: 140 });
      expect(s.height).toBe(s.width);
    }
  });

  it("drops the panel on a frameless mirror and keeps the glass's size", () => {
    const s = normalize({ ...framed(), frame: "none" });
    expect(s.fo).toBe("follow");
    expect(hasPanel(s)).toBe(false);
    expect(s.width).toBe(70);
  });

  it("grows the piece by the margin when a panel is added, and gives it back when removed", () => {
    const glassOnly = normalize(spec({ shape: "round", frame: "oak", width: 70, height: 70 }));
    const withPanel = normalize(withOutline(glassOnly, "square"));
    expect(withPanel.width).toBe(90);
    expect(glassSize(withPanel).w).toBeCloseTo(70, 0);
    expect(normalize(withOutline(withPanel, "follow")).width).toBe(70);
  });

  it("draws every outline as a closed shape the size asked", () => {
    for (const fo of frameOutlineIds) {
      const pts = outerOutline(framed({ fo, shape: "rect", width: 80, height: 120 }));
      const xs = pts.map((p) => p[0]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.8, 1);
      expect(area(pts)).toBeGreaterThan(0.2);
    }
  });

  it("counts the panel in the weight", () => {
    const s = framed();
    const glassOnly = normalize(spec({ shape: "round", frame: "oak", width: Math.round(glassSize(s).w), height: 70 }));
    expect(measure(s).weightKg).toBeGreaterThan(measure(glassOnly).weightKg + 3);
  });

  it("round-trips through the link, and leaves old links as they were", () => {
    const s = framed({ pm: 15 });
    const q = toQuery(s);
    expect(q).toMatch(/fo=square/);
    expect(q).toMatch(/pm=15/);
    expect(fromQuery(new URLSearchParams(q))).toEqual(s);
    expect(toQuery(framed({ pm: 10 }))).not.toMatch(/pm=/);
    expect(toQuery(normalize(spec({ frame: "oak" })))).not.toMatch(/fo=/);
  });
});

describe("frame extras (CON-84)", () => {
  const framed = (patch: Partial<MirrorSpec> = {}) => normalize(spec({ shape: "round", frame: "oak", fo: "square", pm: 10, width: 90, height: 90, ...patch }));

  it("holds the glass of an open frame with spacers, one per 30 cm of its edge, four at least", () => {
    const s = framed({ fill: "open" });
    expect(isOpen(s)).toBe(true);
    // a 70 cm round glass: 2.2 m of edge, so 8 spacers
    expect(spacerCount(s)).toBe(8);
    expect(spacerCount(framed({ fill: "open", width: 40, height: 40, pm: 5 }))).toBe(SPACERS.least);
    expect(spacerCount(framed())).toBe(0);
  });

  it("refuses what the workshop cannot make", () => {
    // spacers and raised glass need a frame of its own outline
    expect(normalize(spec({ frame: "oak", fo: "follow", fill: "open", raised: true }))).toMatchObject({ fill: "panel", raised: false });
    // raised glass needs a solid panel to stand on
    expect(framed({ fill: "open", raised: true })).toMatchObject({ fill: "open", raised: false });
    // a double line needs a frame
    expect(normalize(spec({ frame: "none", double: true })).double).toBe(false);
    expect(normalize(spec({ frame: "brass", double: true })).double).toBe(true);
    // taking the frame off takes every extra with it
    expect(normalize({ ...framed({ fill: "open", double: true }), frame: "none" })).toMatchObject({ fo: "follow", fill: "panel", double: false });
  });

  it("travels in the link, and an older link reads as plain", () => {
    const s = framed({ fill: "open", double: true });
    const q = toQuery(s);
    expect(q).toMatch(/ff=open/);
    expect(q).toMatch(/fd=1/);
    expect(q).not.toMatch(/gr=/);
    expect(fromQuery(new URLSearchParams(q))).toMatchObject({ fill: "open", raised: false, double: true });
    const r = framed({ raised: true });
    expect(fromQuery(new URLSearchParams(toQuery(r))).raised).toBe(true);
    expect(fromQuery(new URLSearchParams("s=round&w=90&h=90&f=oak&fo=square"))).toMatchObject({ fill: "panel", raised: false, double: false });
    expect(toQuery(framed())).not.toMatch(/ff=|gr=|fd=/);
  });

  it("weighs an open frame without its panel, and a double line twice", () => {
    const solid = measure(framed()).weightKg, open = measure(framed({ fill: "open" })).weightKg;
    expect(open).toBeLessThan(solid);
    expect(measure(framed({ double: true })).weightKg).toBeGreaterThan(solid);
  });
});

describe("spacer places (CON-84)", () => {
  it("runs each spacer from the glass's edge out to the frame, a margin long", () => {
    const s = normalize(spec({ shape: "round", frame: "oak", fo: "square", pm: 10, width: 90, height: 90, fill: "open" }));
    const pts = spacerPoints(s);
    expect(pts).toHaveLength(spacerCount(s));
    for (const [g, f] of pts) {
      // a 70 cm round glass centred in a 90 cm square: from 35 cm out to the square's edge
      expect(Math.hypot(g[0], g[1])).toBeCloseTo(0.35, 2);
      // on the square's edge (its corners are softened a little)
      const side = Math.max(Math.abs(f[0]), Math.abs(f[1]));
      expect(side).toBeGreaterThan(0.43);
      expect(side).toBeLessThanOrEqual(0.4501);
    }
    expect(spacerPoints(normalize(spec({ shape: "round", frame: "oak", fo: "square" })))).toEqual([]);
  });
});

describe("splitSet: a set taken apart (CON-301)", () => {
  const base = fromQuery(new URLSearchParams("r=living&s=round&w=50&h=50&x=10&y=120"));
  it("leaves every mirror where it hung, alone, and each opens there again from its address", () => {
    let done = 0;
    for (const room of roomIds) for (const mount of ["wall", "floor"] as const) for (const arr of ["row", "column", "grid", "gallery"] as const)
      for (const qty of [2, 3, 4]) for (const [width, height, gap] of [[35, 60, 5], [60, 120, 25], [45, 45, 40]]) {
        const set = normalize({ ...base, shape: "rect", room, mount, arr, qty, width, height, gap, y: 130 });
        const each = splitSet(set);
        if (!each) continue;
        done++;
        const name = `${room} ${mount} ${arr} ${qty} ${width}x${height}`;
        expect(each, name).toHaveLength(set.qty);
        spots(set).forEach((p, i) => {
          expect(Math.abs(each[i].x - p.x), name).toBeLessThanOrEqual(0.5);
          expect(each[i].y, name).toBe((mount === "wall" ? set.y : 0) + p.dy);
          expect(placement(each[i]).base, name).toBeCloseTo(placement(set).base + p.dy / 100);
          expect(fromQuery(new URLSearchParams(toQuery(each[i]))), name).toEqual(each[i]);
        });
      }
    expect(done).toBeGreaterThan(200);
  });
  it("a row on the wall always comes apart", () => {
    for (const room of roomIds) for (const qty of [2, 3, 4]) {
      const set = normalize({ ...base, room, qty, gap: 20 });
      expect(splitSet(set), `${room} ${qty}`).toHaveLength(set.qty);
    }
  });
  it("is null for one mirror, and for a column that hangs behind the furniture", () => {
    expect(splitSet(base)).toBeNull();
    expect(splitSet(normalize({ ...base, shape: "rect", width: 60, height: 120, qty: 2, arr: "column", gap: 20, y: 20 }))).toBeNull();
  });
});
