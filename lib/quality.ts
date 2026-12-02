/**
 * How hard the 3D view works. It starts in the middle; when the frame rate
 * drops it steps down, and when it recovers it steps back up. A phone gets
 * the same scene, drawn with fewer pixels, smaller shadows and a coarser
 * reflection; on the lowest step the glow pass is switched off too.
 */

export type Quality = {
  /** device-pixel-ratio cap */
  dpr: number;
  /** shadow map size, px */
  shadow: number;
  /** reflection texture size, px, for a single mirror */
  reflector: number;
  /** glow on lights and LEDs (postprocessing) */
  post: boolean;
  /** screen-space shading where surfaces meet: off on the lowest step, where the baked shading is enough */
  ao: "off" | "half" | "full";
  /** the mirror's reflection is redrawn only once the camera stops, not while it moves */
  reflectStatic: boolean;
  /** which download of a room's furniture set: the lite one has lighter meshes and 512 px textures */
  setLod: "lite" | "full";
  /** what the scene may cost per frame (renderer.info), checked by the browser test */
  maxTris: number;
  maxCalls: number;
};

export const QUALITY: readonly Quality[] = [
  { dpr: 1, shadow: 512, reflector: 256, post: false, ao: "off", reflectStatic: true, setLod: "lite", maxTris: 120_000, maxCalls: 80 },
  { dpr: 1.5, shadow: 1024, reflector: 512, post: true, ao: "half", reflectStatic: false, setLod: "full", maxTris: 300_000, maxCalls: 120 },
  { dpr: 2, shadow: 2048, reflector: 1024, post: true, ao: "full", reflectStatic: false, setLod: "full", maxTris: 600_000, maxCalls: 150 },
];

export const START_TIER = 1;

/** For the downloaded image only: drawn once, so it can afford the most. */
export const EXPORT_QUALITY: Quality = { dpr: 2, shadow: 4096, reflector: 2048, post: true, ao: "full", reflectStatic: false, setLod: "full", maxTris: Infinity, maxCalls: Infinity };

export const stepDown = (tier: number) => Math.max(0, tier - 1);
export const stepUp = (tier: number) => Math.min(QUALITY.length - 1, tier + 1);

/** Reflection size for one mirror of a row: a row of several shares the budget. */
export const reflectorSize = (q: Quality, qty: number) => (qty > 1 ? q.reflector / 2 : q.reflector);
