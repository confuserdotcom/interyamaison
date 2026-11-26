import { describe, expect, it } from "vitest";
import {
  DEFAULT_SPEC, LIMITS, type MirrorSpec, ROW_GAP, area, centres, enterRoom, fromQuery, heightRange, measure,
  normalize, offset, outline, perimeter, rowWidth, setSize, slideRange, spots, toQuery,
} from "./mirror";
import { ROOMS, ROOM_SIZE, roomIds } from "./rooms";
import { shapeIds } from "./site";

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

describe("links", () => {
  it("round-trip a configuration", () => {
    const s = normalize({
      room: "salon", wall: "sage", shape: "oval", width: 70, height: 120, frame: "none", thickness: "wide", glass: "bronze",
      bevel: true, led: "front", tone: "cool", antifog: true, mount: "wall", x: -45, y: 110, qty: 3,
      arr: "gallery", gap: 25,
    });
    expect(fromQuery(new URLSearchParams(toQuery(s)))).toEqual(s);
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
