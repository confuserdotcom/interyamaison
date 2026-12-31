"use client";

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Box, C, Cyl, Plant } from "./rooms";

// The shop's mirror wall (CON-201): a clothes rail and a shelf of folded clothes, which step aside
// for the mirrors (lib/wallAside.ts). The clothes are drawn as cloth, not slabs: each garment is a
// cut-out silhouette with soft edges on a wooden hanger, and all of them are one mesh with
// coloured vertices, so a rack of eight garments costs one draw call, not sixteen.

type Cut = "shirt" | "dress" | "jacket";

/** A garment's outline, hanging from its shoulders at y = 0: across in x, down in -y, in m. */
function outline(cut: Cut): THREE.Shape {
  const s = new THREE.Shape();
  // half the shoulders, half the hem, the length, and how far the sleeves stand out at the armpit
  const [sh, hem, len, waist] =
    cut === "dress" ? [0.17, 0.3, 0.98, 0.13] : cut === "jacket" ? [0.25, 0.25, 0.7, 0.24] : [0.22, 0.21, 0.72, 0.21];
  s.moveTo(-0.06, 0);
  s.lineTo(-sh, -0.045);
  s.lineTo(-sh - 0.02, -0.24);
  s.lineTo(-waist, -0.27);
  s.quadraticCurveTo(-waist - 0.01, -len * 0.55, -hem, -len);
  s.lineTo(hem, -len);
  s.quadraticCurveTo(waist + 0.01, -len * 0.55, waist, -0.27);
  s.lineTo(sh + 0.02, -0.24);
  s.lineTo(sh, -0.045);
  s.lineTo(0.06, 0);
  s.quadraticCurveTo(0, -0.06, -0.06, 0);
  return s;
}

function painted(g: THREE.BufferGeometry, color: THREE.Color) {
  const flat = g.index ? g.toNonIndexed() : g;
  const n = flat.getAttribute("position").count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) { c[i] = color.r; c[i + 1] = color.g; c[i + 2] = color.b; }
  flat.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return flat;
}

// plain hex, not C: this module and rooms.tsx import each other, and C is not there yet when this list is built
const GARMENTS: { cut: Cut; color: string }[] = [
  { cut: "jacket", color: "#8a6f5a" },
  { cut: "shirt", color: "#ece3d3" },
  { cut: "shirt", color: "#bcd6e6" },
  { cut: "dress", color: "#b8573e" },
  { cut: "shirt", color: "#b9cdaa" },
  { cut: "jacket", color: "#3d4a5c" },
  { cut: "dress", color: "#f1c4b8" },
  { cut: "shirt", color: "#f6f3ee" },
];

/** rail height and its distance from the wall, m */
const RAIL_Y = 1.6, RAIL_Z = 0.3;
/** half the rail's length, m: what it needs on the wall */
export const RAIL_HALF = 0.75;

/** made the first time the shop is shown, then kept: they never change */
const onceMade = <T,>(make: () => T) => { let made: T | undefined; return () => (made ??= make()); };
const rack = onceMade(rackGeometry), folded = onceMade(foldedGeometry);

/** The garments and their hangers as one geometry, centred on the rail at x = 0. */
function rackGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const wood = new THREE.Color(C.oak), hook = new THREE.Color(C.brass);
  const step = (2 * RAIL_HALF - 0.25) / (GARMENTS.length - 1);
  GARMENTS.forEach(({ cut, color }, i) => {
    const x = -RAIL_HALF + 0.125 + i * step;
    // a slight turn and lean each, as clothes pushed along a rail hang
    const turn = Math.sin(i * 2.3) * 0.38;
    const place = new THREE.Matrix4().compose(
      new THREE.Vector3(x, RAIL_Y - 0.075, RAIL_Z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(i * 1.7) * 0.03, Math.PI / 2 + turn, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const cloth = new THREE.ExtrudeGeometry(outline(cut), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 });
    cloth.translate(0, 0, -0.01);
    const shade = new THREE.Color(color).multiplyScalar(0.94 + ((i * 37) % 7) / 60);
    parts.push(painted(cloth, shade).applyMatrix4(place));
    // the hanger's bar across the shoulders, and its hook up to the rail
    const bar = new THREE.BoxGeometry(cut === "jacket" ? 0.46 : 0.4, 0.014, 0.012).translate(0, 0.005, 0);
    parts.push(painted(bar, wood).applyMatrix4(place));
    const up = new THREE.CylinderGeometry(0.003, 0.003, 0.07, 5).translate(0, 0.045, 0);
    parts.push(painted(up, hook).applyMatrix4(place));
  });
  const merged = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/** A free-standing brass clothes rail with eight garments, centred at `x` on the mirror wall. */
export function ClothesRail({ x }: { x: number }) {
  const geo = rack();
  return (
    <group position={[x, 0, 0]}>
      <Cyl at={[0, RAIL_Y, RAIL_Z]} r={0.014} h={2 * RAIL_HALF} color={C.brass} metal={1} rough={0.35} rot={[0, 0, Math.PI / 2]} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Cyl at={[s * (RAIL_HALF - 0.02), RAIL_Y / 2, RAIL_Z]} r={0.014} h={RAIL_Y} color={C.brass} metal={1} rough={0.35} />
          <Box at={[s * (RAIL_HALF - 0.02), 0.01, RAIL_Z]} size={[0.05, 0.02, 0.42]} color={C.ink} rough={0.5} />
        </group>
      ))}
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
    </group>
  );
}

/** half the shelf unit's width, with the plant beside it, m */
export const SHELF_HALF = 0.55;

/** Folded clothes and two shoe boxes on the shelves, as one geometry (shelf unit's own coordinates). */
function foldedGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // every fold is the same rounded slab: made once, then copied into place
  const fold = new RoundedBoxGeometry(0.3, 0.055, 0.22, 2, 0.02);
  const stack = (x: number, y: number, colors: string[]) => colors.forEach((c, i) => {
    // each fold a little off the one below, as a stack really sits
    // rounded: a folded jumper has soft edges, a box has none
    const g = new THREE.BufferGeometry().copy(fold).translate(x + Math.sin(i * 2.1) * 0.012, y + 0.03 + i * 0.058, 0.14 + Math.cos(i * 1.3) * 0.008);
    parts.push(painted(g, new THREE.Color(c)));
  });
  stack(-0.25, 1.065, ["#ece3d3", C.sky, "#8a6f5a", C.white]);
  stack(0.12, 1.065, ["#3d4a5c", C.sage, "#b8573e"]);
  stack(-0.2, 1.565, [C.blush, "#ece3d3"]);
  for (const [x, c] of [[0.12, "#e8dccb"], [0.2, "#2b2420"]] as const) {
    parts.push(painted(new THREE.BoxGeometry(0.16, 0.11, 0.2).translate(x + (c === "#2b2420" ? 0.06 : -0.06), 1.565 + 0.055, 0.14), new THREE.Color(c)));
  }
  // brass brackets under each shelf, so the boards hang on something
  for (const y of [1.05, 1.55]) for (const bx of [-0.42, 0.22]) {
    parts.push(painted(new THREE.BoxGeometry(0.02, 0.12, 0.022).translate(bx, y - 0.075, 0.012), new THREE.Color(C.brass)));
    parts.push(painted(new THREE.BoxGeometry(0.02, 0.02, 0.2).translate(bx, y - 0.025, 0.11), new THREE.Color(C.brass)));
  }
  const merged = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/** Two oak shelves on the wall with folded clothes, and a plant on the floor beside them, centred at `x`. */
export function FoldedShelf({ x }: { x: number }) {
  const geo = folded();
  return (
    <group position={[x, 0, 0]}>
      {[1.05, 1.55].map((y) => <Box key={y} at={[-0.1, y, 0.14]} size={[0.8, 0.03, 0.27]} color={C.oak} rough={0.6} />)}
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <Plant at={[0.42, 0, 0.3]} s={0.7} />
    </group>
  );
}
