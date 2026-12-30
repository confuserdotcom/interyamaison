// A mirror's solid parts as plain three.js geometry, with no React and no renderer, so the same
// shapes can be written to a file: the GLB and USDZ a phone opens in augmented reality (CON-386,
// ADR 0036). The studio's MirrorModel.tsx draws the same parts with its own lights, glow and
// reflections; the looks and measures both read are here, so the file and the studio never drift.
import * as THREE from "three";
import { bevelStrip } from "@/lib/bevel";
import { TEXTURE_SPAN, along, unwrap } from "@/lib/frameUV";
import { FRONT_GLOW, FRONT_STRIP, fair, ringBand } from "@/lib/glow";
import { DOUBLE_GAP, FRAME_DEPTH, FRAME_WIDTH, type MirrorSpec, RAISE, type ToneId, glassDepth, hasPanel, isOpen, offset, outerOutline, shapeOutline, spacerPoints } from "@/lib/mirror";
import type { Pt } from "@/lib/sketch";
import type { FrameId, GlassId } from "@/lib/site";

/** each frame's plain look, before its scanned finish arrives */
export const FRAME: Record<FrameId, { color: string; metalness: number; roughness: number }> = {
  brass: { color: "#b8935a", metalness: 1, roughness: 0.32 },
  silver: { color: "#c9ccd0", metalness: 1, roughness: 0.28 },
  oak: { color: "#c9a77c", metalness: 0, roughness: 0.7 },
  walnut: { color: "#6f4a33", metalness: 0, roughness: 0.62 },
  // powder coat: a satin paint on metal, not a polished metal
  black: { color: "#1f1c1a", metalness: 0.15, roughness: 0.62 },
};
export const TINT: Record<GlassId, string> = { clear: "#ffffff", bronze: "#e0b98c", smoked: "#8f8a86" };
export const TONE: Record<ToneId, string> = { warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff" };
/** the edge of float glass is green: you see it most on a frameless mirror */
export const GLASS_EDGE = "#9ec2b4";

/** m: the frame opening is 2 mm inside the outline; the pane stops a little further in */
export const PANE_INSET = 0.003;
/** m from the wall to the panel's face: just behind the glass, which sits on it (CON-71) */
export const PANEL_FRONT = glassDepth(true) - 0.0015;
/** the second line of a double frame (CON-84): a thinner moulding, a little lower than the first */
export const LINE_WIDTH = 0.008, LINE_DEPTH = FRAME_DEPTH * 0.7;
/** m: the frame's bevel; its face is this far in front of the extrusion's depth */
export const FRAME_BEVEL = 0.003;
/** m: the silvering seen at a bevelled mirror's very edge, where the chamfer cuts through to the back (CON-27) */
export const SILVER_EDGE = 0.0012;
/** an open frame's spacer (CON-84): a small bar from the glass's edge to the frame, m */
export const SPACER = 0.012;

/** Texture coordinates that run along the moulding, so grain and brushing turn the corners with it. */
export function mouldingUV(o: Pt[]): THREE.UVGenerator {
  const { at, length } = along(o);
  const k = 1 / TEXTURE_SPAN;
  const uv = (u: number, v: number) => new THREE.Vector2(u * k, v * k);
  return {
    generateTopUV(_g, v, a, b, c) {
      const pts = [a, b, c].map((i) => at(v[i * 3], v[i * 3 + 1]));
      const us = unwrap(pts.map((p) => p[0]), length);
      return pts.map((p, i) => uv(us[i], p[1]));
    },
    generateSideWallUV(_g, v, a, b, c, d) {
      const pts = [a, b, c, d].map((i) => [at(v[i * 3], v[i * 3 + 1])[0], v[i * 3 + 2]]);
      const us = unwrap(pts.map((p) => p[0]), length);
      return pts.map((p, i) => uv(us[i], p[1]));
    },
  };
}

export const v2 = (pts: Pt[]) => pts.map(([x, y]) => new THREE.Vector2(x, y));
export const toShape = (pts: Pt[]) => new THREE.Shape(v2(pts));

/** a scanned finish in public/materials/, by its file's stem */
export type Scan = "oak-color" | "oak-normal" | "walnut-color" | "walnut-normal" | "brushed-normal";

/** a material as a file can carry it: PBR numbers, sRGB colours, optional scans */
export type Look = { name: string; color: string; metalness: number; roughness: number; map?: Scan; normalMap?: Scan; emissive?: string };
export type Part = { name: string; geometry: THREE.BufferGeometry; look: Look };

/**
 * The finish a frame wears in a file. Close to the studio's frameMaterial, but a file has no
 * studio light to lean on: the phone lights it from the room it sees, so the numbers are the
 * plain ones and the scans only bring the grain and the brushing.
 */
export function frameLook(frame: FrameId): Look {
  const base = { name: `frame-${frame}`, ...FRAME[frame] };
  if (frame === "brass") return { ...base, normalMap: "brushed-normal" };
  // the scan carries the wood's colour; walnut is darkened a touch to read as walnut next to oak (as in the studio)
  if (frame === "oak") return { ...base, color: "#ffffff", roughness: 0.78, map: "oak-color", normalMap: "oak-normal" };
  if (frame === "walnut") return { ...base, color: "#9c7c66", roughness: 0.72, map: "walnut-color", normalMap: "walnut-normal" };
  return base;
}

/** a silvered mirror: a near-perfect metal, so the phone shows the room it sees in it */
const glassLook = (glass: GlassId): Look => ({ name: `glass-${glass}`, color: TINT[glass], metalness: 1, roughness: 0.02 });

/** a band of rings round an outline, as plain geometry (the strength is the studio's glow; a file shows the strip lit) */
function band(o: Pt[], rings: [number, number][]) {
  const b = ringBand(o, rings);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(b.positions, 3));
  g.setIndex(b.index);
  g.computeVertexNormals();
  return g;
}

/**
 * A mirror's solid parts in metres, its centre at the origin, its back on z = 0 and its face
 * towards +z: the wall a phone finds is z = 0. What the studio adds round it (the swing, the
 * halo on the wall, the shadow gap, steam) is the room's, not the mirror's, and stays out.
 * `n` is how many points round a curve: fewer than the studio, as a file must stay light.
 */
export function mirrorParts(spec: MirrorSpec, n = 120): Part[] {
  const dims = { shape: spec.shape, width: spec.width, height: spec.height, custom: spec.custom, frame: spec.frame, fo: spec.fo, pm: spec.pm, fill: spec.fill };
  const framed = spec.frame !== "none";
  const o = shapeOutline(dims, n);
  const panelled = hasPanel(dims);
  const open = isOpen(dims);
  const edge = panelled ? outerOutline(dims, n) : o;
  const fw = FRAME_WIDTH[spec.thickness];
  const frame = framed ? frameLook(spec.frame as FrameId) : null;
  const parts: Part[] = [];
  const add = (name: string, geometry: THREE.BufferGeometry, look: Look, z = 0) => {
    if (z) geometry.translate(0, 0, z);
    parts.push({ name, geometry, look });
  };

  add("back", new THREE.ShapeGeometry(toShape(open ? o : edge)).translate(0, 0, 0.001), { name: "back", color: "#2a2622", metalness: 0, roughness: 0.9 });

  if (frame) {
    const moulding = fair(edge, [0, fw + DOUBLE_GAP + LINE_WIDTH]);
    const frameOut = offset(moulding, fw);
    const ring = toShape(frameOut);
    ring.holes.push(new THREE.Path(v2(offset(edge, -0.002))));
    add("frame", new THREE.ExtrudeGeometry(ring, { bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, depth: FRAME_DEPTH, UVGenerator: mouldingUV(edge) }), frame);
    if (panelled && !open) {
      const board = toShape(edge);
      board.holes.push(new THREE.Path(v2(o)));
      add("panel", new THREE.ExtrudeGeometry(board, { bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, depth: PANEL_FRONT - 0.003, UVGenerator: mouldingUV(edge) }), frame);
    }
    if (open) {
      spacerPoints(dims, n).forEach(([a, b], i) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const bar = new THREE.BoxGeometry(len + fw / 2, SPACER, PANEL_FRONT - 0.004);
        bar.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]));
        bar.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (PANEL_FRONT - 0.004) / 2);
        add(`spacer-${i}`, bar, frame);
      });
    }
    if (spec.double) {
      const lineAt = panelled ? offset(edge, -DOUBLE_GAP - LINE_WIDTH) : offset(moulding, fw + DOUBLE_GAP);
      const line = toShape(offset(lineAt, LINE_WIDTH));
      line.holes.push(new THREE.Path(v2(lineAt)));
      add("line", new THREE.ExtrudeGeometry(line, { bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, depth: LINE_DEPTH, UVGenerator: mouldingUV(lineAt) }), frame);
    }
  }

  // a frameless mirror still has a body: the glass on its backing; raised glass sits on a riser of its shape
  const slab = () => new THREE.ExtrudeGeometry(toShape(o), { bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, depth: 0.012 });
  const edgeLook: Look = { name: "glass-edge", color: GLASS_EDGE, metalness: 0.3, roughness: 0.12 };
  const glassZ = glassDepth(framed) + (spec.raised && framed ? RAISE : 0);
  if (!framed) add("slab", slab(), edgeLook);
  else if (spec.raised) add("riser", slab(), edgeLook, glassZ - RAISE - 0.0015);

  const visible = framed ? offset(o, -PANE_INSET) : o;
  const glass = glassLook(spec.glass);
  if (spec.bevel) {
    const strip = bevelStrip(visible);
    add("glass", new THREE.ShapeGeometry(toShape(strip.inner)), glass, glassZ);
    const chamfer = new THREE.BufferGeometry();
    chamfer.setAttribute("position", new THREE.BufferAttribute(strip.positions, 3));
    chamfer.setIndex(strip.index);
    chamfer.computeVertexNormals();
    add("chamfer", chamfer, { ...glass, name: `chamfer-${spec.glass}`, roughness: 0.06 }, glassZ);
  } else add("glass", new THREE.ShapeGeometry(toShape(visible)), glass, glassZ);

  // a front-lit mirror shows its strip lit, in its tone; the light it throws is the room's
  if (spec.led === "front") {
    const front = fair(o, [...FRONT_GLOW, ...FRONT_STRIP].map(([d]) => d));
    add("led", band(front, FRONT_STRIP), { name: `led-${spec.tone}`, color: TONE[spec.tone], metalness: 0, roughness: 0.5, emissive: TONE[spec.tone] }, glassZ + 0.001);
  }
  return parts;
}
