import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "./procTex";

/**
 * House plants built from code: each leaf is a real blade (a grid bent along
 * its length, creased along the midrib, narrowing to a tip), carried on a
 * stem that arcs out of the pot under its own weight. Everything for one
 * plant is merged into a few meshes, so a plant costs three draw calls.
 * Sizes are in metres, for a plant standing on the floor (y = 0).
 */

export type PlantKind = "floor" | "snake";

/** the leaf outline: half-width at a point `u` along the blade (0 base, 1 tip), as a share of the widest */
export const LEAF_SHAPE: Record<PlantKind, (u: number) => number> = {
  // broad and rounded, widest a little below the middle, a soft point at the tip
  floor: (u) => Math.sin(Math.PI * Math.pow(u, 0.72)) * (1 - 0.15 * u),
  // a sword: full width from just above the soil, tapering only near the tip
  snake: (u) => Math.min(1, u * 9) * Math.pow(1 - u, 0.42),
};

export type LeafSpec = {
  kind: PlantKind;
  length: number; // m
  width: number; // m, at the widest
  droop: number; // radians the tip bends down from the base direction
  fold: number; // how deep the crease is, as a share of the half-width
  twist: number; // radians the blade turns about its own spine, base to tip
};

const ALONG = 12, ACROSS = 7;

/**
 * One leaf blade in its own frame: base at the origin, growing along +Y,
 * its face towards +Z. Returns positions, vertex colours and the index.
 */
export function leafBlade(s: LeafSpec, base: THREE.Color, edge: THREE.Color, seed: number) {
  const r = rng(seed);
  const shape = LEAF_SHAPE[s.kind];
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  // the spine: a curve that bends further down the further out it gets
  let y = 0, z = 0;
  const spine: [number, number, number][] = [];
  for (let i = 0; i <= ALONG; i++) {
    const u = i / ALONG;
    spine.push([y, z, s.droop * Math.pow(u, 1.6)]);
    const a = s.droop * Math.pow(u + 0.5 / ALONG, 1.6), step = s.length / ALONG;
    y += Math.cos(a) * step;
    z -= Math.sin(a) * step;
  }
  const tmp = new THREE.Color();
  const wobble = r() * 0.4;
  for (let i = 0; i <= ALONG; i++) {
    const u = i / ALONG;
    const [sy, sz, a] = spine[i];
    const half = (s.width / 2) * shape(u);
    const turn = s.twist * u;
    for (let j = 0; j < ACROSS; j++) {
      const v = (j / (ACROSS - 1)) * 2 - 1; // -1 left edge, 0 midrib, 1 right edge
      // across the blade: a V crease at the midrib, the edges curling a touch
      const x0 = v * half, lift = s.fold * half * Math.abs(v) * (1 - 0.35 * Math.abs(v)) + 0.004 * Math.sin(u * 9 + wobble) * Math.abs(v);
      const x = x0 * Math.cos(turn) - lift * Math.sin(turn);
      const n = x0 * Math.sin(turn) + lift * Math.cos(turn);
      // the crease lifts along the blade's normal, which tilts as the spine bends
      pos.push(x, sy + n * Math.sin(a), sz + n * Math.cos(a));
      // darker at the base and along the midrib, lighter towards the edge and the tip
      const k = Math.min(1, 0.25 + 0.55 * Math.abs(v) + 0.25 * u);
      tmp.copy(base).lerp(edge, s.kind === "snake" ? (Math.abs(v) > 0.8 ? 0.9 : 0.12 * (1 + Math.sin(u * 38 + v * 2))) : k);
      if (j === (ACROSS - 1) / 2) tmp.lerp(edge, 0.35); // the midrib catches the light
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < ALONG; i++) {
    for (let j = 0; j < ACROSS - 1; j++) {
      const a = i * ACROSS + j, b = a + 1, c = a + ACROSS, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { pos, col, idx };
}

export type PlantPart = { leaves: THREE.BufferGeometry; stems: THREE.BufferGeometry | null };

const GREEN: Record<PlantKind, [string, string]> = {
  floor: ["#2f4a26", "#7f9e5a"],
  snake: ["#2c4630", "#c9c27a"],
};

/** a stem from (0, soil, 0) to `tip`, sagging outwards, as a thin tube */
function stem(tip: THREE.Vector3, soil: number, radius: number) {
  const mid = new THREE.Vector3(tip.x * 0.35, soil + (tip.y - soil) * 0.75, tip.z * 0.35);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, soil - 0.01, 0), mid, tip);
  // the stem is measured in 40 steps, not 200: the same curve to a hundredth of a millimetre
  curve.arcLengthDivisions = 40;
  return new THREE.TubeGeometry(curve, 10, radius, 5, false);
}

function placed(blade: ReturnType<typeof leafBlade>, m: THREE.Matrix4) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(blade.pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(blade.col, 3));
  g.setIndex(blade.idx);
  g.applyMatrix4(m);
  return g;
}

/**
 * Places a blade: its spine (+Y) along `dir`, its face (+Z) turned as close
 * to `face` as the spine allows (up for a leaf held out, outwards for an
 * upright one), then rolled by `roll` about the spine.
 */
function aim(at: THREE.Vector3, dir: THREE.Vector3, face: THREE.Vector3, roll: number) {
  const y = dir.clone().normalize();
  const z = face.clone().sub(y.clone().multiplyScalar(face.dot(y))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.multiply(new THREE.Matrix4().makeRotationY(roll));
  m.setPosition(at);
  return m;
}

/**
 * The leaves (and stems) of one plant, the same each time for a seed.
 * `soil` is the height of the soil in the pot.
 */
export function buildPlant(kind: PlantKind, seed: number, soil: number): PlantPart {
  const r = rng(seed);
  const [dark, light] = GREEN[kind].map((c) => new THREE.Color(c));
  const leaves: THREE.BufferGeometry[] = [], stems: THREE.BufferGeometry[] = [];
  if (kind === "snake") {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const turn = i * 2.4 + r() * 0.6, out = 0.015 + r() * 0.05;
      const lean = 0.05 + r() * 0.22; // radians from upright
      const dir = new THREE.Vector3(Math.cos(turn) * Math.sin(lean), Math.cos(lean), Math.sin(turn) * Math.sin(lean));
      const base = new THREE.Vector3(Math.cos(turn) * out, soil - 0.01, Math.sin(turn) * out);
      const spec: LeafSpec = { kind, length: 0.45 + r() * 0.5, width: 0.06 + r() * 0.03, droop: 0.05 + r() * 0.15, fold: 0.45, twist: (r() - 0.5) * 1.4 };
      const shade = dark.clone().lerp(light, r() * 0.08);
      const outward = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
      leaves.push(placed(leafBlade(spec, shade, light, seed * 31 + i), aim(base, dir, outward, (r() - 0.5) * 0.8)));
    }
  } else {
    const n = 16;
    for (let i = 0; i < n; i++) {
      // a spiral of stems: the young ones near the top stand upright, the old ones arch out low
      const age = i / (n - 1);
      const turn = i * 2.4 + r() * 0.5;
      const height = soil + 0.22 + (1 - age) * 0.6 + r() * 0.1;
      const reach = 0.06 + age * 0.24 + r() * 0.05;
      const tip = new THREE.Vector3(Math.cos(turn) * reach, height, Math.sin(turn) * reach);
      stems.push(stem(tip, soil, 0.007));
      // the blade carries on outwards from the stem, tilted up a little, then droops
      const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
      const dir = out.clone().multiplyScalar(0.75 + age * 0.2).add(new THREE.Vector3(0, 0.75 - age * 0.45, 0));
      const size = 0.75 + r() * 0.35 - age * 0.1;
      const spec: LeafSpec = { kind, length: 0.42 * size, width: 0.27 * size, droop: 0.5 + age * 0.6 + r() * 0.3, fold: 0.22 + r() * 0.1, twist: (r() - 0.5) * 0.5 };
      const shade = dark.clone().lerp(light, 0.08 + r() * 0.15);
      leaves.push(placed(leafBlade(spec, shade, light, seed * 31 + i), aim(tip, dir, new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.5)));
    }
  }
  const merged = mergeGeometries(leaves)!;
  merged.computeVertexNormals();
  leaves.forEach((g) => g.dispose());
  const stemGeo = stems.length ? mergeGeometries(stems) : null;
  stems.forEach((g) => g.dispose());
  return { leaves: merged, stems: stemGeo };
}

/**
 * A plant pot turned on a lathe: a gently tapered wall, a rolled rim, and
 * the inside down to the soil. Radius `r` at the rim, height `h`.
 */
export function potProfile(r: number, h: number): THREE.Vector2[] {
  const foot = r * 0.74, wall = r * 0.08;
  return [
    [0, 0], [foot - 0.006, 0], [foot, 0.006],
    [r * 0.96, h - 0.03], [r, h - 0.022], [r + 0.006, h - 0.01], [r, h],
    [r - wall, h], [r - wall, h - 0.015], [r - wall - 0.004, h * 0.86], [0, h * 0.86],
  ].map(([x, y]) => new THREE.Vector2(x, y));
}

/** the soil's height inside a pot of height `h` */
export const soilHeight = (h: number) => h * 0.86 + 0.012;
