import { describe as group, expect, it } from "vitest";
import { DEFAULT_SPEC, type MirrorSpec, normalize } from "./mirror";
import { EYE, PRESETS, describe, eyeShot, glassLine, standDistance, standings, visibleRange } from "./visibility";

const spec = (patch: Partial<MirrorSpec>): MirrorSpec => normalize({ ...DEFAULT_SPEC, frame: "none", ...patch });

group("glassLine", () => {
  it("runs from the bottom edge to the top edge of a hung mirror", () => {
    const { bottom, top } = glassLine(spec({ shape: "rect", width: 60, height: 80, y: 130 }));
    expect(bottom.y).toBeCloseTo(1.3, 6);
    expect(top.y).toBeCloseTo(2.1, 6);
    expect(bottom.z).toBeCloseTo(top.z, 9);
  });

  it("reaches the top of an arch's curve", () => {
    const { bottom, top } = glassLine(spec({ shape: "arch", width: 80, height: 160, y: 100 }));
    expect(bottom.y).toBeCloseTo(1, 6);
    expect(top.y).toBeCloseTo(2.6, 6);
  });

  it("leans a floor mirror back against the wall", () => {
    const { bottom, top } = glassLine(spec({ shape: "rect", width: 60, height: 160, mount: "floor" }));
    expect(top.z).toBeLessThan(bottom.z);
    expect(top.y - bottom.y).toBeGreaterThan(1.55);
  });
});

group("visibleRange on a hung mirror (hand-computed: from 2·bottom − eye to 2·top − eye)", () => {
  it("1.62 m in front of a 60 × 80 mirror hung at 130 cm: from 108.4 cm up", () => {
    const eye = EYE * 1.62;
    const r = visibleRange(spec({ shape: "rect", width: 60, height: 80, y: 130 }), 162, 1)!;
    expect(r.from).toBeCloseTo((2 * 1.3 - eye) * 100, 6);
    expect(r.from).toBeCloseTo(108.368, 3);
    expect(r.to).toBe(162);
  });

  it("does not depend on how far away you stand", () => {
    const s = spec({ shape: "arch", width: 80, height: 160, y: 100 });
    const near = visibleRange(s, 162, 0.6)!, far = visibleRange(s, 162, 3)!;
    expect(near.from).toBeCloseTo(far.from, 6);
    expect(near.to).toBeCloseTo(far.to, 6);
    expect(near.from).toBeCloseTo(48.368, 3);
  });

  it("a mirror out of reach shows nothing", () => {
    expect(visibleRange(spec({ shape: "rect", width: 30, height: 30, y: 260 }), 100, 1)).toBeNull();
  });
});

group("visibleRange on a leaning floor mirror", () => {
  // independent check: march down the body and test each point against the glass directly
  function brute(s: MirrorSpec, cm: number, d: number) {
    const { bottom, top } = glassLine(s);
    const ty = top.y - bottom.y, tz = top.z - bottom.z;
    const eye = { y: EYE * cm / 100, z: d };
    const seen: number[] = [];
    for (let p = 0; p <= cm; p += 0.25) {
      const P = { y: p / 100, z: d };
      // the body point's image behind the glass
      const len = Math.hypot(ty, tz), ny = -tz / len, nz = ty / len;
      const k = 2 * ((P.y - bottom.y) * ny + (P.z - bottom.z) * nz);
      const I = { y: P.y - k * ny, z: P.z - k * nz };
      // where the line from the eye to that image crosses the glass, as a share of the glass
      const dy = I.y - eye.y, dz = I.z - eye.z;
      const den = dy * ny + dz * nz;
      const t = ((bottom.y - eye.y) * ny + (bottom.z - eye.z) * nz) / den;
      const M = { y: eye.y + t * dy, z: eye.z + t * dz };
      const u = ((M.y - bottom.y) * ty + (M.z - bottom.z) * tz) / (len * len);
      if (u >= 0 && u <= 1) seen.push(p);
    }
    return { from: Math.min(...seen), to: Math.max(...seen) };
  }

  const floor = spec({ shape: "rect", width: 60, height: 160, mount: "floor" });

  it("matches a point-by-point check of the body", () => {
    for (const [cm, d] of [[165, 1], [120, 1], [185, 1.7], [165, 2.5]] as const) {
      const r = visibleRange(floor, cm, d)!, b = brute(floor, cm, d);
      expect(Math.abs(r.from - b.from)).toBeLessThan(0.3);
      expect(Math.abs(r.to - b.to)).toBeLessThan(0.3);
    }
  });

  it("depends on the distance, unlike a hung mirror", () => {
    const short = spec({ room: "salon", shape: "rect", width: 60, height: 100, mount: "floor" });
    const near = visibleRange(short, 165, 0.8)!, far = visibleRange(short, 165, 2.5)!;
    expect(Math.abs(near.to - far.to)).toBeGreaterThan(1);
  });
});

group("describe", () => {
  const see = (s: MirrorSpec, cm: number) => describe(visibleRange(s, cm, 1), cm);

  it("1.62 m, 60 × 80 at 130 cm: from the head to the chest", () => {
    expect(see(spec({ shape: "rect", width: 60, height: 80, y: 130 }), 162)).toEqual({ kind: "span", from: "head", to: "chest" });
  });

  it("1.62 m, 80 × 160 arch at 100 cm: from the head to the hips", () => {
    expect(see(spec({ shape: "arch", width: 80, height: 160, y: 100 }), 162)).toEqual({ kind: "span", from: "head", to: "hips" });
  });

  it("a 1.20 m child under a mirror hung at 110 cm sees only the top of their head", () => {
    // from 2 × 1.10 − 1.1232 = 1.077 m: above the chin (1.044 m)
    expect(see(spec({ shape: "rect", width: 60, height: 60, y: 110 }), PRESETS.child)).toEqual({ kind: "top" });
  });

  it("a tall mirror low on the wall shows the whole person", () => {
    expect(see(spec({ room: "shop", mount: "wall", shape: "rect", width: 60, height: 160, y: 40 }), PRESETS.adult)).toEqual({ kind: "whole" });
  });

  it("a low mirror shows the legs and not the face", () => {
    // top 1.10 m: up to 2.2 − 1.544 = 0.656 m, past the knees (0.47 m), short of the hips (0.87 m)
    expect(see(spec({ room: "shop", mount: "wall", shape: "rect", width: 60, height: 60, y: 50 }), PRESETS.adult)).toEqual({ kind: "noFace", from: "knees", to: "feet" });
  });

  it("nothing in view says so", () => {
    expect(describe(null, 150)).toEqual({ kind: "none" });
  });
});

group("standings and the eye view", () => {
  it("puts the chosen person in front of the mirror and the others a step back on either side", () => {
    const s = spec({ x: 40 });
    const at = standings(s, 3, 1, 1);
    expect(at[1]).toEqual({ x: 0.4, z: 1 });
    expect(at[0].x).toBeCloseTo(1.15, 9);
    expect(at[2].x).toBeCloseTo(-0.35, 9);
    expect(at[0].z).toBeGreaterThan(1);
  });

  it("stands in front of a mirror, not in the gap of a pair", () => {
    const s = spec({ width: 60, qty: 2, x: 0 });
    expect(standings(s, 1, 0, 1)[0].x).toBeCloseTo(-0.5, 9);
  });

  it("the salon's person stands behind the barber chairs", () => {
    expect(standDistance("salon")).toBeGreaterThan(1.4);
    expect(standDistance("living")).toBe(1);
  });

  it("puts the camera at the eyes, looking level when the glass is at eye height", () => {
    const s = spec({ shape: "arch", width: 80, height: 160, y: 100 });
    const shot = eyeShot(s, 165, { x: 0, z: 1 });
    expect(shot.position[1]).toBeCloseTo(EYE * 1.65, 9);
    expect(shot.target[1]).toBeCloseTo(EYE * 1.65, 9);
    expect(shot.position[2]).toBeLessThan(1);
  });

  it("looks down at a low mirror", () => {
    const s = spec({ room: "shop", mount: "wall", shape: "rect", width: 60, height: 60, y: 50 });
    const shot = eyeShot(s, 165, { x: 0, z: 1 });
    expect(shot.target[1]).toBeLessThan(1.1);
    expect(shot.target[1]).toBeGreaterThan(0.5);
  });
  it("keeps everyone inside a narrow room", () => {
    const narrow = normalize({ ...DEFAULT_SPEC, ww: 150, wh: 220 });
    for (const at of standings(narrow, 3, 0, 1)) {
      expect(Math.abs(at.x)).toBeLessThanOrEqual(0.75 - 0.3 + 1e-9);
    }
    // on today's wall the others still stand 75 cm to each side
    expect(standings(DEFAULT_SPEC, 3, 0, 1).map((a) => a.x)).toEqual([0, 0.75, -0.75]);
  });
});
