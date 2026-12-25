import { type Surface, checker, concrete, hex, normalMap, plaster, tiles, weave, woodFloor, woodGrain } from "./procTex";

// What each painted surface of the 3D rooms is made of, and its pixels. No three.js and no page here,
// so a worker can paint them while the visitor already uses the page (components/studio/surfaces.ts).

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

export type Pixels = { size: number; color: Uint8ClampedArray; rough: Uint8ClampedArray; normal: Uint8ClampedArray };

/** the side of each surface's pictures, in pixels, known before they are painted */
export const SIZE: Record<SurfaceId, number> = { plaster: 256, wood: 512, tile: 512, zellige: 512, checker: 512, concrete: 512, oak: 256, walnut: 256, weave: 512 };
/** the one colour each surface shows until it is painted: about its average */
export const FLAT: Record<SurfaceId, string> = { plaster: "#f4f4f4", wood: "#c9ad86", tile: "#efede8", zellige: "#ebe7dd", checker: "#959089", concrete: "#cbc7c0", oak: "#c3a07a", walnut: "#69452e", weave: "#e0dcd7" };

export function paint(id: SurfaceId): Pixels {
  const { s, bump } = MAKE[id]();
  return { size: s.size, color: s.color, rough: s.rough, normal: normalMap(s.height, s.size, bump) };
}
