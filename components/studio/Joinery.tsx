"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Panel, type Wall, type Wood, finishColour, finishPaint, footOf } from "@/lib/boiserie";
import { type Front, type Rect, frontStyle, layout } from "@/lib/boiserie/layout";
import { lattice } from "@/lib/mashrabiya";
import { SLAT, SLAT_GAP } from "@/lib/placement";
import { loadPicture } from "./picture";

/** cm: how far each kind of piece comes out from the wall */
const DEPTH: Record<Wall["work"], number> = { entree: 32, mur: 16, tv: 40, lit: 38, niche: 16, biblio: 34, bureau: 58, commode: 45, dressing: 58, vasque: 46, cuisine: 58, separation: 24 };
/** cm: a room divider stands clear of the wall, so the daylight shows through it */
const CLEAR = 45;
/** cm: how far into the room the piece reaches, for the room's own furniture to make way (rooms.tsx Fit) */
export const reachOf = (w: Wall) => (w.work === "lit" ? 215 : w.work === "separation" ? CLEAR + 30 : DEPTH[w.work] + 25);

type V3 = [number, number, number];
/** a box in cm: its left, its foot and its back, then its size */
const block = (x: number, y: number, z: number, w: number, h: number, d: number) => {
  const g = new THREE.BoxGeometry(Math.max(0.1, w) / 100, Math.max(0.1, h) / 100, Math.max(0.1, d) / 100);
  g.translate((x + w / 2) / 100, (y + h / 2) / 100, (z + d / 2) / 100);
  return g;
};
/** m: how much of the piece one picture of the finish covers */
const TILE = 1.2;
/** every board takes the grain at its true size, running up it: the picture is laid by where the point is, not stretched on each face */
function grain(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.8, top = Math.abs(n.getY(i)) > 0.8;
    uv[i * 2] = (side ? p.getZ(i) : p.getX(i)) / TILE;
    uv[i * 2 + 1] = (top ? p.getZ(i) : p.getY(i)) / TILE;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}
/** one drawing for all these parts, whatever their number */
function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!parts.length) return null;
  const flat = parts.map((g) => { const f = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(f.attributes)) if (k !== "position" && k !== "normal") f.deleteAttribute(k); return f; });
  const all = mergeGeometries(flat);
  for (const g of new Set([...parts, ...flat])) g.dispose();
  return all && grain(all);
}

/** a half-round bead standing up, its flat side at z */
function bead(x: number, y: number, z: number, w: number, h: number, d: number) {
  const g = new THREE.CylinderGeometry(w / 200, w / 200, h / 100, 10, 1, true, -Math.PI / 2, Math.PI);
  g.scale(1, 1, d / (w / 2));
  g.translate((x + w / 2) / 100, (y + h / 2) / 100, z / 100);
  return g;
}
/** a low pyramid on a square of the wall */
function peak(x: number, y: number, z: number, w: number, h: number, d: number) {
  const a: V3 = [x, y, z], b: V3 = [x + w, y, z], c: V3 = [x + w, y + h, z], e: V3 = [x, y + h, z], t: V3 = [x + w / 2, y + h / 2, z + d];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([a, b, t, b, c, t, c, e, t, e, a, t].flat().map((n) => n / 100)), 3));
  g.computeVertexNormals();
  return g;
}

type Parts = { wood: THREE.BufferGeometry[]; dark: THREE.BufferGeometry[]; lamp: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; mirror: THREE.BufferGeometry[]; white: THREE.BufferGeometry[]; metal: THREE.BufferGeometry[]; cloth: THREE.BufferGeometry[] };

/**
 * A face in one of the styles, its back at z (cm), and as thick as the plain wall of that style: what hangs on a
 * dressed wall stands on the same plane as on a plain one (WOOD_FACE, lib/placement.ts).
 */
function face(out: Parts, r: Rect, style: Panel, z: number) {
  const { x, y, w, h } = r;
  const even = (size: number, about: number) => { const n = Math.max(1, Math.round(size / about)); return Array.from({ length: n }, (_, i) => ({ at: (i * size) / n, size: size / n })); };
  switch (style) {
    case "slats": {
      // the backing comes in front of the skirting (16 mm), which would show white between the slats
      out.dark.push(block(x, y, z, w, h, 1.9));
      const pitch = (SLAT + SLAT_GAP) * 100, n = Math.max(1, Math.floor((w + SLAT_GAP * 100) / pitch)), start = x + (w - n * pitch + SLAT_GAP * 100) / 2;
      for (let i = 0; i < n; i++) out.wood.push(block(start + i * pitch, y, z + 1.4, SLAT * 100, h, 1.9));
      return;
    }
    case "flute":
      out.wood.push(block(x, y, z, w, h, 0.6));
      for (const c of even(w, 4)) out.wood.push(bead(x + c.at, y, z + 0.6, c.size, h, 1.4));
      return;
    case "textile":
      out.wood.push(block(x, y, z, w, h, 0.4));
      for (const c of even(w, 20)) out.wood.push(bead(x + c.at, y, z + 0.4, c.size, h, 1.6));
      return;
    case "geo":
      out.wood.push(block(x, y, z, w, h, 0.4));
      for (const a of even(w, 30)) for (const b of even(h, 30)) out.wood.push(peak(x + a.at, y + b.at, z + 0.4, a.size, b.size, 1.6));
      return;
    case "clad":
      out.dark.push(block(x, y, z, w, h, 1.7));
      for (const b of even(h, 14)) out.wood.push(block(x, y + b.at + 0.25, z + 0.6, w, b.size - 0.5, 1.4));
      return;
    case "frames": case "dado": {
      out.wood.push(block(x, y, z, w, h, 1.1));
      if (w < 16 || h < 16) return;
      const m = Math.min(9, w * 0.12, h * 0.12), t = 1.8;
      for (const c of even(w, 62)) {
        const fx = x + c.at + m, fw = c.size - 2 * m, fy = y + m, fh = h - 2 * m;
        out.wood.push(block(fx, fy, z + 1.1, fw, t, 0.9), block(fx, fy + fh - t, z + 1.1, fw, t, 0.9), block(fx, fy, z + 1.1, t, fh, 0.9), block(fx + fw - t, fy, z + 1.1, t, fh, 0.9));
      }
      return;
    }
    case "screen": {
      const l = lattice(w / 100, h / 100);
      const shape = new THREE.Shape(l.outer.map(([a, b]) => new THREE.Vector2(a, b)));
      for (const hole of l.holes) shape.holes.push(new THREE.Path(hole.map(([a, b]) => new THREE.Vector2(a, b))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 1 });
      g.translate((x + w / 2) / 100, (y + h / 2) / 100, (z + 2) / 100);
      out.wood.push(g);
      return;
    }
    default:
      out.dark.push(block(x, y, z, w, h, 1));
      for (const c of even(w, 60)) out.wood.push(block(x + c.at + 0.15, y, z + 0.6, c.size - 0.3, h, 1.4));
  }
}

const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y >= b.y - 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/** the whole piece, in cm from its left edge and from the floor, as groups that each wear one material */
function build(w: Wall): Parts {
  const plan = layout(w), depth = DEPTH[w.work], divider = w.work === "separation";
  const out: Parts = { wood: [], dark: [], lamp: [], glass: [], mirror: [], white: [], metal: [], cloth: [] };
  const base = divider ? CLEAR : 0;
  if (plan.panel) face(out, plan.panel, w.panel, base + (divider ? depth / 2 : 0));
  // a unit on a dressed wall starts at the face of the panel; cupboards over a worktop are shallower than the ones under it
  const back = plan.panel && !divider ? 1.5 : base;
  const deep = (r: Rect) => ((w.work === "cuisine" || w.work === "bureau") && r.y > 100 && r.h < 170 ? 34 : depth);
  const T = 1.8;
  for (const b of plan.bodies) {
    const d = deep(b);
    if (divider || b.w <= 5) { out.wood.push(block(b.x, b.y, back, b.w, b.h, divider ? depth * 0.5 : d)); continue; }
    out.wood.push(
      block(b.x, b.y, back, T, b.h, d), block(b.x + b.w - T, b.y, back, T, b.h, d),
      block(b.x, b.y, back, b.w, T, d), block(b.x, b.y + b.h - T, back, b.w, T, d), block(b.x, b.y, back, b.w, b.h, 0.8),
    );
  }
  for (const b of plan.bays) {
    const host = divider ? undefined : plan.bodies.find((r) => inside(b, r));
    const d = host ? deep(host) : divider ? depth : 14;
    const z = divider ? back - depth * 0.25 : back;
    out.wood.push(
      block(b.x, b.y, z, T, b.h, d), block(b.x + b.w - T, b.y, z, T, b.h, d), block(b.x, b.y, z, b.w, T, d), block(b.x, b.y + b.h - T, z, b.w, T, d),
    );
    if (!divider) (host ? out.wood : out.dark).push(block(b.x, b.y, z, b.w, b.h, host ? 1.6 : 2.6));
    for (let k = 1; k <= b.shelves; k++) out.wood.push(block(b.x, b.y + (k * b.h) / (b.shelves + 1), z, b.w, T, d - 1));
    if (b.rail) out.metal.push(block(b.x + T, b.y + b.h - 9, z + d / 2, b.w - 2 * T, 2, 2));
    if (b.glass) out.glass.push(block(b.x + T, b.y + T, z + d - 0.8, b.w - 2 * T, b.h - 2 * T, 0.6));
    if (b.lit) for (let k = 0; k <= b.shelves; k++) out.lamp.push(block(b.x + 3, b.y + ((k + 1) * b.h) / (b.shelves + 1) - (k === b.shelves ? T + 0.8 : 0.8), z + d - 4, b.w - 6, 0.7, 1.2));
  }
  for (const b of plan.boards) {
    const top = w.work === "bureau" || w.work === "cuisine" || w.work === "vasque";
    out.wood.push(block(b.x, b.y, divider ? back - depth * 0.25 : back, b.w, b.h, top ? depth + 2 : divider ? depth : 20));
  }
  const cut = (f: Front): Rect => ({ x: f.x + 0.25, y: f.y + 0.25, w: f.w - 0.5, h: f.h - 0.5 });
  plan.fronts.forEach((f, i) => {
    const host = plan.bodies.find((r) => inside(f, r)), z = back + (host ? deep(host) : depth), r = cut(f);
    // sliding panels run one behind the other
    const at = z + (f.kind === "slide" && i % 2 ? 2.2 : 0);
    if (f.kind === "glass" || f.kind === "mirrored") {
      (f.kind === "glass" ? out.glass : out.mirror).push(block(r.x + 1.6, r.y + 1.6, at + 0.6, r.w - 3.2, r.h - 3.2, 0.6));
      out.metal.push(block(r.x, r.y, at, r.w, 1.6, 2), block(r.x, r.y + r.h - 1.6, at, r.w, 1.6, 2), block(r.x, r.y, at, 1.6, r.h, 2), block(r.x + r.w - 1.6, r.y, at, 1.6, r.h, 2));
      for (let y = f.y + 38; f.kind === "glass" && y < f.y + f.h - 20; y += 38) out.wood.push(block(f.x, y, back, f.w, T, deep(host ?? f) - 2));
    } else {
      const style = frontStyle(w);
      if (style === "smooth") out.wood.push(block(r.x, r.y, at, r.w, r.h, 1.9)); else face(out, r, style, at);
    }
    // the way it opens: a bar, a cut in the edge, or nothing to see
    if (w.opening === "handle") {
      if (f.kind === "drawer") out.metal.push(block(f.x + f.w / 2 - 8, f.y + f.h / 2, at + 2, 16, 1.2, 2.4));
      else out.metal.push(block(f.side === "left" ? f.x + f.w - 5 : f.x + 4, Math.min(f.y + f.h - 22, Math.max(f.y + 4, 95)), at + 2, 1.2, 18, 2.4));
    } else if (w.opening !== "push") out.dark.push(block(f.x + (w.opening === "grip" ? f.w / 2 - 6 : 0.5), f.y + f.h - 1.4, at + 0.6, w.opening === "grip" ? 12 : f.w - 1, 1.2, 1.6));
  });
  // the strips on the wall itself: behind the panel they stand out by a finger, so the light shows round it
  if (plan.panel && w.light.includes("edge")) {
    const r = plan.panel, d = 0.8;
    out.lamp.push(block(r.x - d, r.y, 0.4, d, r.h, 0.8), block(r.x + r.w, r.y, 0.4, d, r.h, 0.8), block(r.x - d, r.y + r.h, 0.4, r.w + 2 * d, d, 0.8));
  }
  for (const r of plan.lines) out.lamp.push(block(r.x, r.y, back + 1.6, r.w, r.h, 0.5));
  if (w.light.includes("floor") && plan.panel) out.lamp.push(block(1, 0.4, back + 2.2, w.width - 2, 0.8, 0.7));
  if (w.light.includes("tv")) for (const p of plan.props.filter((p) => p.kind === "tv")) out.lamp.push(block(p.x - 0.8, p.y - 0.8, back + 1.8, p.w + 1.6, p.h + 1.6, 0.6));
  for (const r of plan.under) out.lamp.push(block(r.x + 3, r.y - 0.7, back + 2, r.w - 6, 0.7, 1.4));
  if (w.light.includes("top")) { const r = plan.panel ?? { x: 0, y: 0, w: plan.w, h: plan.h }; out.lamp.push(block(r.x + 1, r.y + r.h - 1, (divider ? base : back) + 1.4, r.w - 2, 0.8, 0.7)); }
  for (const p of plan.props) {
    if (p.kind === "tv") out.metal.push(block(p.x, p.y, back + 2, p.w, p.h, 4));
    if (p.kind === "basin") out.white.push(block(p.x, p.y, back + 6, p.w, p.h, 34));
    if (p.kind === "hood") out.metal.push(block(p.x, p.y, back, p.w, 5, 46), block(p.x + p.w * 0.25, p.y, back, p.w * 0.5, p.h, 26));
    if (p.kind === "bed") {
      out.wood.push(block(p.x, 8, back + 2, p.w, 18, 200));
      out.white.push(block(p.x + 1, 26, back + 2, p.w - 2, 22, 198));
      out.cloth.push(block(p.x - 1, 27, back + 70, p.w + 2, 23, 132));
      for (const k of [0.06, 0.53]) out.white.push(block(p.x + p.w * k, 47, back + 6, p.w * 0.41, 12, 42));
    }
  }
  return out;
}

const textures = new Map<string, Promise<THREE.Texture>>();
/** the finish of the composer, as the same picture it shows; its plain colour until the picture is here */
function useFinish(wood: Wood) {
  const invalidate = useThree((s) => s.invalidate);
  const src = /url\("(.+?)"\)/.exec(finishPaint(wood))?.[1];
  const [got, setGot] = useState<{ src: string; map: THREE.Texture } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    let p = textures.get(src);
    if (!p) {
      p = loadPicture(src).then((t) => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
      textures.set(src, p);
    }
    p.then((map) => { if (live) { setGot({ src, map }); invalidate(); } }, () => textures.delete(src));
    return () => { live = false; };
  }, [src, invalidate]);
  return { map: src && got?.src === src ? got.map : null, colour: finishColour(wood) };
}

/** what the composer drew, in the room: built from the same layout, a few draw calls however many doors it has (CON-457) */
export function Joinery({ wall, at }: { wall: Wall; at: { x: number; y: number } }) {
  const parts = useMemo(() => {
    const p = build(wall);
    return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, join(v)])) as Record<keyof Parts, THREE.BufferGeometry | null>;
  }, [wall]);
  useEffect(() => () => { for (const g of Object.values(parts)) g?.dispose(); }, [parts]);
  const { map, colour } = useFinish(wall.wood);
  const gloss = wall.material === "lacquer" ? 0.28 : wall.material === "fabric" ? 0.95 : 0.55;
  const glow = wall.light.includes("under") && layout(wall).under.length > 0;
  return (
    <group position={[(at.x - wall.width / 2) / 100, (at.y - footOf(wall)) / 100, 0.002]}>
      {parts.wood && (
        <mesh geometry={parts.wood} castShadow receiveShadow>
          {map ? <meshStandardMaterial key={map.uuid} map={map} roughness={gloss} side={THREE.DoubleSide} /> : <meshStandardMaterial key="plain" color={colour} roughness={gloss} side={THREE.DoubleSide} />}
        </mesh>
      )}
      {parts.dark && <mesh geometry={parts.dark} receiveShadow><meshStandardMaterial color="#1c1917" roughness={0.95} /></mesh>}
      {parts.metal && <mesh geometry={parts.metal} castShadow><meshStandardMaterial color="#1d1c1b" roughness={0.32} metalness={0.45} /></mesh>}
      {parts.white && <mesh geometry={parts.white} castShadow receiveShadow><meshStandardMaterial color="#f3efe8" roughness={0.6} /></mesh>}
      {parts.cloth && <mesh geometry={parts.cloth} castShadow receiveShadow><meshStandardMaterial color="#b9a892" roughness={0.95} /></mesh>}
      {parts.mirror && <mesh geometry={parts.mirror}><meshStandardMaterial color="#dfe3e4" roughness={0.06} metalness={1} /></mesh>}
      {parts.glass && <mesh geometry={parts.glass}><meshStandardMaterial color="#dfe8ea" roughness={0.05} transparent opacity={0.22} depthWrite={false} /></mesh>}
      {parts.lamp && <mesh geometry={parts.lamp}><meshBasicMaterial color={new THREE.Color(3, 2.3, 1.45)} toneMapped={false} /></mesh>}
      {/* two lights at most, whatever is lit: each one costs every material in the room */}
      {wall.light.some((l) => l === "top" || l === "edge" || l === "slats" || l === "tv") && <pointLight color="#ffd49a" intensity={1.1} distance={2.2} position={[wall.width / 200, wall.height / 100 - 0.15, 0.3]} />}
      {(glow || wall.light.includes("niches")) && <pointLight color="#ffcf90" intensity={0.8} distance={1.8} position={[wall.width / 200, glow ? 0.18 : 1.3, 0.35]} />}
    </group>
  );
}
