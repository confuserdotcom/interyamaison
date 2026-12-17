/**
 * The light a neon throws on the wall behind it, worked out on a coarse grid: the tubes' length in
 * each cell, spread three ways (tight against the glass, the soft glow, the wash over the wall).
 * Plain arithmetic rather than a canvas blur, which Safari does not have. Pure, so it is tested.
 */
import type { P2 } from "./neonPath";

export type Glow = { data: Float32Array; w: number; h: number };

/** three box blurs in a row come close to a Gaussian of `sigma` cells */
function blur(src: Float32Array, w: number, h: number, sigma: number) {
  const a = src.slice(), b = new Float32Array(src.length);
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const n = 2 * r + 1;
  const pass = (from: Float32Array, to: Float32Array, lines: number, len: number, step: number, next: number) => {
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      for (let i = 0; i < Math.min(r, len); i++) sum += from[l * next + i * step];
      for (let i = 0; i < len; i++) {
        if (i + r < len) sum += from[l * next + (i + r) * step];
        if (i - r - 1 >= 0) sum -= from[l * next + (i - r - 1) * step];
        to[l * next + i * step] = sum / n;
      }
    }
  };
  // each round blurs the rows into b and the columns back into a
  for (let k = 0; k < 3; k++) { pass(a, b, h, w, 1, w); pass(b, a, w, h, w, 1); }
  return a;
}

/**
 * `paths` in metres, centred on the sign, y up; the grid covers `width` x `height` metres round it.
 * The values are how much light lands, 0 at the grid's edge and never more than 1: where strokes
 * crowd, the wall fills with light, it does not burn out and swallow the tubes.
 */
export function wallGlow(paths: P2[][], width: number, height: number, cell = 0.01): Glow {
  const w = Math.max(8, Math.round(width / cell)), h = Math.max(8, Math.round(height / cell));
  const line = new Float32Array(w * h);
  for (const p of paths) for (let i = 1; i < p.length; i++) {
    const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    const n = Math.max(1, Math.ceil((L / cell) * 2));
    for (let s = 0; s < n; s++) {
      const t = (s + 0.5) / n;
      const x = Math.floor(((p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t) / width + 0.5) * w);
      const y = Math.floor((0.5 - (p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t) / height) * h);
      if (x >= 0 && y >= 0 && x < w && y < h) line[y * w + x] += L / n / cell;
    }
  }
  // sigma in metres and how strong each is behind a lone tube
  const data = new Float32Array(w * h);
  for (const [sigma, k] of [[0.012, 0.75], [0.04, 0.3], [0.14, 0.11]] as const) {
    const b = blur(line, w, h, sigma / cell);
    // a blurred line peaks at 1 / (sigma * sqrt(2 pi)) per cell of sigma
    const peak = (sigma / cell) * Math.sqrt(2 * Math.PI);
    for (let i = 0; i < data.length; i++) data[i] += b[i] * peak * k;
  }
  // fades out before the grid ends: no edge on the wall
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y) / (Math.min(w, h) * 0.25);
    const f = Math.min(1, e);
    data[y * w + x] = (1 - Math.exp(-1.1 * data[y * w + x])) * f * f * (3 - 2 * f);
  }
  return { data, w, h };
}
