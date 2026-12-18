/**
 * Surfaces for the 3D rooms, generated in code instead of downloaded:
 * plaster, wood floors, wood grain, tiles, a checkerboard and concrete.
 * Each texture is a colour map, a roughness map and a height field (turned
 * into a normal map), all seamless so they can repeat across a wall.
 * Pure and deterministic: the same seed always gives the same pixels, so it
 * is tested here and drawn by components/studio/surfaces.ts.
 */

export type Rgb = [number, number, number];
export type Surface = {
  size: number;
  /** RGBA, sRGB */
  color: Uint8ClampedArray;
  /** RGBA, linear; roughness in the green channel as three.js reads it */
  rough: Uint8ClampedArray;
  /** 0..1 per pixel, used for the normal map */
  height: Float32Array;
};

/** Small fast seeded generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t: number) => t * t * (3 - 2 * t);
const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * Value noise that repeats every `period` units on both axes, so a texture
 * built from it has no seam. Returns values in 0..1.
 */
export function periodicNoise(period: number, seed: number) {
  const r = rng(seed);
  const grid = Float32Array.from({ length: period * period }, () => r());
  const at = (i: number, j: number) => grid[mod(j, period) * period + mod(i, period)];
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y);
    const fx = fade(x - i), fy = fade(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** Several octaves of periodicNoise; u and v are 0..1 across the texture. */
export function fbm(base: number, octaves: number, seed: number) {
  const layers = Array.from({ length: octaves }, (_, o) => ({ n: periodicNoise(base << o, seed + o * 101), f: base << o, a: 0.5 ** o }));
  const total = layers.reduce((s, l) => s + l.a, 0);
  return (u: number, v: number) => layers.reduce((s, l) => s + l.n(u * l.f, v * l.f) * l.a, 0) / total;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export function hex(h: string): Rgb {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

type Pixel = { c: Rgb; r: number; h: number };

function build(size: number, px: (u: number, v: number, x: number, y: number) => Pixel): Surface {
  const color = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const { c, r, h } = px(x / size, y / size, x, y);
      const i = y * size + x, k = i * 4;
      color[k] = c[0]; color[k + 1] = c[1]; color[k + 2] = c[2]; color[k + 3] = 255;
      const g = Math.round(clamp01(r) * 255);
      rough[k] = 255; rough[k + 1] = g; rough[k + 2] = 0; rough[k + 3] = 255;
      height[i] = clamp01(h);
    }
  }
  return { size, color, rough, height };
}

/** Lime plaster: almost flat colour, a soft cloudy variation, a fine tooth. */
export function plaster(base: Rgb, size = 256, seed = 1): Surface {
  const cloud = fbm(4, 4, seed), tooth = fbm(32, 2, seed + 7);
  return build(size, (u, v) => {
    const k = cloud(u, v), t = tooth(u, v);
    return { c: shade(base, 0.965 + k * 0.06 + (t - 0.5) * 0.015), r: 0.86 + t * 0.1, h: k * 0.35 + t * 0.65 };
  });
}

/**
 * Wood floor: planks in rows, each its own tone, grain along the plank,
 * dark joints between planks and staggered end joints.
 */
export function woodFloor(light: Rgb, dark: Rgb, size = 512, rows = 6, seed = 2): Surface {
  const r = rng(seed);
  const tones = Array.from({ length: rows }, () => r());
  const ends = Array.from({ length: rows }, () => r());
  const grain = fbm(4, 4, seed + 3), fine = periodicNoise(64, seed + 5);
  return build(size, (u, v) => {
    const row = Math.floor(v * rows), inRow = v * rows - row;
    const end = mod(u - ends[row], 1);
    const joint = inRow < 0.025 || end < 0.004;
    const g = grain(u, v), w = fine(u * 8, v * 64);
    const rings = 0.5 + 0.5 * Math.sin((inRow + (g - 0.5) * 0.5) * Math.PI * 14);
    let c = mix(light, dark, clamp01(tones[row] * 0.45 + rings * 0.3 + w * 0.15));
    if (joint) c = shade(c, 0.62);
    return { c, r: joint ? 0.9 : 0.5 + rings * 0.18, h: joint ? 0 : 0.6 + rings * 0.2 + w * 0.2 };
  });
}

/** Furniture wood (oak, walnut): long grain without planks. */
export function woodGrain(light: Rgb, dark: Rgb, size = 256, seed = 3): Surface {
  // fine, nearly straight lines along u, gently bent, with darker streaks
  const warp = fbm(2, 3, seed), streak = periodicNoise(32, seed + 4), fine = periodicNoise(128, seed + 9);
  return build(size, (u, v) => {
    const line = 0.5 + 0.5 * Math.sin((v + (warp(u, v) - 0.5) * 0.025) * Math.PI * 2 * 40);
    const st = streak(u * 2, v * 32), w = fine(u * 4, v * 128);
    const k = clamp01(line * 0.14 + st * 0.6 + w * 0.26);
    return { c: mix(light, dark, k), r: 0.5 + line * 0.12, h: line * 0.5 + w * 0.5 };
  });
}

/**
 * Square tiles with grout. `wobble` is how much each tile's tone varies:
 * low for factory tiles, high for hand-made zellige, which also gets a
 * glossy, slightly uneven glaze.
 */
export function tiles(face: Rgb, grout: Rgb, n = 4, wobble = 0.03, size = 512, seed = 4): Surface {
  const r = rng(seed);
  const tone = Array.from({ length: n * n }, () => 1 + (r() - 0.5) * 2 * wobble);
  const glaze = fbm(8, 3, seed + 1);
  const gw = 0.035;
  return build(size, (u, v) => {
    const i = Math.floor(u * n), j = Math.floor(v * n);
    const fu = u * n - i, fv = v * n - j;
    const edge = Math.min(fu, fv, 1 - fu, 1 - fv);
    if (edge < gw / 2) return { c: grout, r: 0.92, h: 0 };
    const g = glaze(u, v);
    const k = tone[j * n + i] + (g - 0.5) * wobble;
    // the glaze rounds off towards the edges of each tile
    const lip = clamp01(edge / 0.08);
    return { c: shade(face, k), r: 0.12 + (1 - lip) * 0.1 + g * wobble * 2, h: 0.55 + lip * 0.35 + g * wobble * 3 };
  });
}

/** A polished two-colour checkerboard, as in a salon. */
export function checker(a: Rgb, b: Rgb, n = 4, size = 512, seed = 5): Surface {
  const cloud = fbm(6, 3, seed);
  return build(size, (u, v) => {
    const i = Math.floor(u * n), j = Math.floor(v * n);
    const fu = u * n - i, fv = v * n - j;
    const seam = Math.min(fu, fv, 1 - fu, 1 - fv) < 0.006;
    const k = cloud(u, v);
    const c = (i + j) % 2 ? a : b;
    return { c: shade(c, seam ? 0.85 : 0.97 + k * 0.06), r: seam ? 0.6 : 0.18 + k * 0.1, h: seam ? 0.2 : 0.8 };
  });
}

/** Smoothed concrete: cloudy grey with small specks of aggregate. */
export function concrete(base: Rgb, size = 512, seed = 6): Surface {
  const cloud = fbm(4, 5, seed), speck = periodicNoise(128, seed + 2);
  return build(size, (u, v) => {
    const k = cloud(u, v), s = speck(u * 128, v * 128);
    const dot = s > 0.82 ? (s - 0.82) * 2.5 : 0;
    return { c: shade(base, 0.9 + k * 0.18 - dot * 0.25), r: 0.7 + k * 0.2, h: k * 0.6 + dot };
  });
}

/** A flat-woven wool rug: rows of stitches, each row half a stitch along, the wool a little uneven. */
export function weave(wool: Rgb, rows = 32, size = 512, seed = 7): Surface {
  const uneven = fbm(4, 4, seed), thread = periodicNoise(128, seed + 2);
  return build(size, (u, v) => {
    const row = Math.floor(v * rows), across = v * rows - row;
    const along = mod(u * (rows / 2) + (row % 2) / 2, 1);
    // a stitch: a small loaf, lower where it meets the next one and the next row
    const loaf = Math.sqrt(Math.sin(across * Math.PI) * Math.sin(along * Math.PI));
    const k = uneven(u, v), t = thread(u * 128, v * 128);
    return { c: shade(wool, 0.68 + loaf * 0.24 + k * 0.14 + t * 0.06), r: 0.95, h: loaf };
  });
}

/**
 * A tangent-space normal map (OpenGL convention, row 0 at the bottom, as a
 * DataTexture is read) from a height field, wrapping at the edges so it
 * stays seamless. `strength` is how steep the bumps look.
 */
export function normalMap(height: Float32Array, size: number, strength = 2): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const h = (x: number, y: number) => height[mod(y, size) * size + mod(x, size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const k = (y * size + x) * 4;
      out[k] = Math.round((-dx / len) * 127.5 + 127.5);
      out[k + 1] = Math.round((-dy / len) * 127.5 + 127.5);
      out[k + 2] = Math.round((1 / len) * 127.5 + 127.5);
      out[k + 3] = 255;
    }
  }
  return out;
}
