"use client";

import * as THREE from "three";
import { type Surface, checker, concrete, hex, normalMap, plaster, tiles, weave, woodFloor, woodGrain } from "@/lib/procTex";

/**
 * The room's surfaces as three.js textures. Each kind is generated once,
 * the first time it is asked for, and kept: they are small and every room
 * reuses them, so they are never disposed.
 */

export type SurfaceId = "plaster" | "wood" | "tile" | "zellige" | "checker" | "concrete" | "oak" | "walnut" | "weave";

const MAKE: Record<SurfaceId, () => { s: Surface; bump: number }> = {
  // near white, so the material colour (the wall paint) shows through
  plaster: () => ({ s: plaster(hex("#f6f6f6"), 256, 11), bump: 1.2 }),
  wood: () => ({ s: woodFloor(hex("#dcc4a0"), hex("#a98760"), 512, 6, 12), bump: 1.5 }),
  tile: () => ({ s: tiles(hex("#f3f1ec"), hex("#c8c3ba"), 4, 0.025, 512, 13), bump: 3 }),
  zellige: () => ({ s: tiles(hex("#f1ede4"), hex("#d0c9bc"), 8, 0.07, 512, 14), bump: 3 }),
  checker: () => ({ s: checker(hex("#3a3532"), hex("#efe9df"), 4, 512, 15), bump: 1 }),
  concrete: () => ({ s: concrete(hex("#cfcbc4"), 512, 16), bump: 1.5 }),
  oak: () => ({ s: woodGrain(hex("#d2b189"), hex("#a8835a"), 256, 17), bump: 1 }),
  walnut: () => ({ s: woodGrain(hex("#7a5238"), hex("#4f3221"), 256, 18), bump: 1 }),
  // near white too: the rug's wool gives the colour
  weave: () => ({ s: weave(hex("#f4f1ec"), 32, 512, 19), bump: 2 }),
};

export type SurfaceMaps = { map: THREE.DataTexture; roughnessMap: THREE.DataTexture; normalMap: THREE.DataTexture };

const cache = new Map<SurfaceId, SurfaceMaps>();

function texture(data: Uint8ClampedArray, size: number, srgb: boolean) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** The three maps of a surface, shared by every material that uses it. */
export function surface(id: SurfaceId): SurfaceMaps {
  let maps = cache.get(id);
  if (!maps) {
    const { s, bump } = MAKE[id]();
    maps = {
      map: texture(s.color, s.size, true),
      roughnessMap: texture(s.rough, s.size, false),
      normalMap: texture(normalMap(s.height, s.size, bump), s.size, false),
    };
    cache.set(id, maps);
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
    const c = t.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };
  return { map: one(base.map), roughnessMap: one(base.roughnessMap), normalMap: one(base.normalMap) };
}
