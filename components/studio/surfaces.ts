"use client";

import { invalidate } from "@react-three/fiber";
import * as THREE from "three";
import { hex } from "@/lib/procTex";
import { sharing } from "@/lib/sharedPictures";
import { FLAT, type Pixels, SIZE, type SurfaceId, paint } from "@/lib/surfaceMaps";

/**
 * The room's surfaces as three.js textures. Each kind is made once, the first time it is asked for, and
 * kept: they are small and every room reuses them, so they are never disposed.
 *
 * Painting them takes a phone most of a second, so a worker does it: the textures are handed out at once
 * in one flat colour, at their final size, and their pixels arrive a moment later. Nothing waits for them.
 */
export type { SurfaceId };
export type SurfaceMaps = { map: THREE.DataTexture; roughnessMap: THREE.DataTexture; normalMap: THREE.DataTexture };

const cache = new Map<SurfaceId, SurfaceMaps>();

let worker: Worker | null | undefined;
const waiting = new Set<SurfaceId>();
function askWorker(id: SurfaceId) {
  waiting.add(id);
  if (worker === undefined) {
    try {
      worker = new Worker(new URL("./surfaces.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<{ id: SurfaceId; p: Pixels }>) => fill(e.data.id, e.data.p);
      // an old or locked-down browser: painted here instead, one at a time so the page can breathe between two
      worker.onerror = () => { worker = null; for (const w of waiting) later(w); };
    } catch { worker = null; }
  }
  if (worker) worker.postMessage(id); else later(id);
}
const later = (id: SurfaceId) => setTimeout(() => { if (waiting.has(id)) fill(id, paint(id)); }, 0);

function fill(id: SurfaceId, p: Pixels) {
  waiting.delete(id);
  const m = cache.get(id);
  if (!m) return;
  put(m.map, p.color); put(m.roughnessMap, p.rough); put(m.normalMap, p.normal);
  invalidate();
}

/** the copies of each texture, which carry their own scale but share its pixels: they are told when those arrive */
const copies = new Map<THREE.Texture, Set<THREE.Texture>>();
function put(t: THREE.DataTexture, pixels: Uint8ClampedArray) {
  (t.image.data as Uint8ClampedArray).set(pixels);
  t.needsUpdate = true;
  // not needsUpdate: it marks the shared pixels as changed once more for each copy, and they were sent as many times
  for (const c of copies.get(t) ?? []) c.version++;
  copies.delete(t);
}

function texture(size: number, [r, g, b]: readonly number[], srgb: boolean) {
  const data = new Uint8ClampedArray(size * size * 4);
  new Uint32Array(data.buffer).fill(((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  const all = new Set<THREE.Texture>();
  copies.set(t, all);
  t.clone = function () {
    const c = THREE.DataTexture.prototype.clone.call(t) as typeof t;
    if (copies.has(t)) { all.add(c); c.addEventListener("dispose", () => all.delete(c)); }
    return c;
  };
  return t;
}

/** The three maps of a surface, shared by every material that uses it. */
export function surface(id: SurfaceId): SurfaceMaps {
  let maps = cache.get(id);
  if (!maps) {
    const n = SIZE[id];
    maps = { map: texture(n, hex(FLAT[id]), true), roughnessMap: texture(n, [255, 215, 0], false), normalMap: texture(n, [128, 128, 255], false) };
    cache.set(id, maps);
    askWorker(id);
  }
  return maps;
}

/**
 * The same maps, repeated (rx, ry) times. Clones share the pixels on the GPU
 * and only carry their own repeat, so they are cheap; the caller disposes them.
 */
export function repeated(id: SurfaceId, rx: number, ry: number): SurfaceMaps {
  const base = surface(id);
  const one = (t: THREE.DataTexture) => {
    const c = sharing(t);
    c.repeat.set(rx, ry);
    return c;
  };
  return { map: one(base.map), roughnessMap: one(base.roughnessMap), normalMap: one(base.normalMap) };
}
