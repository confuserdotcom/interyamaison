/**
 * Another finish of the same frame, from one photo. The atelier sells Sable's aluminium frame in
 * brushed brass, light oak, walnut and matt black (catalogue/choices.csv), but only the brass one
 * was photographed. The frame's pixels are repainted in the finish's swatch colour, each keeping
 * its own light and shade (its brightness against the frame's middle brightness), so the outline,
 * the bevel, the highlights and the shadow side stay exactly as photographed. Glass and
 * reflections are not warm metal and are left alone. Then place() relights the scene as usual.
 *
 *   npm run imagegen -- refinish --in sable-cutout.png --colour "#2b2420" --out sable-black.png
 */
import sharp from "sharp";

/** "#rrggbb" to [r, g, b] */
export function hex(c) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (!m) throw new Error(`a colour is #rrggbb, not "${c}"`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * How much of a pixel is warm metal (brass, gold): 0 below `from` of red minus blue, 1 above `to`,
 * a ramp between so the repainted edge has no seam. Sable's frame is 40 to 56 across its width;
 * the glass beside it 19 to 26, a beige curtain reflected in it about the same (measured).
 */
export function metal(r, b, from = 28, to = 40) {
  return Math.min(1, Math.max(0, (r - b - from) / (to - from)));
}

/**
 * @param {Buffer|Uint8Array} cut  a cutout, RGBA PNG (transparent around the product)
 * @param {string} colour  the finish's swatch, "#rrggbb"
 * @param {{ band?: number }} [o]  band: only pixels this close to the outline, as a share of the
 *   product's width, can be frame (a warm object reflected in the middle of the glass is not)
 * @returns {Promise<Buffer>} the same cutout in the other finish, RGBA PNG
 */
export async function refinish(cut, colour, { band = 0.035 } = {}) {
  const target = hex(colour);
  const { data, info } = await sharp(cut).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  // inside the band: the alpha eroded by the band's width marks what is too far from the edge
  const r = Math.max(1, Math.round(band * w));
  const alpha = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = data[i * 4 + 3];
  // sharp's dilate grows the dark: on a white-on-black mask it shrinks the product, by half its
  // width (measured: erode grew it)
  const deep = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } })
    .threshold(128).dilate(2 * r + 1).extractChannel(0).raw().toBuffer();
  const warm = new Float32Array(w * h);
  let sum = 0, n = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 8 || deep[i] > 0) continue;
    warm[i] = metal(data[i * 4], data[i * 4 + 2]);
    if (warm[i] > 0.99) { sum += luma(data, i); n++; }
  }
  if (n < 50) throw new Error("no warm metal frame near the outline: this repaints a brass or gold frame");
  const weight = frameBand(warm, alpha, w, h, r);
  const mid = sum / n;
  const out = Buffer.from(data);
  for (let i = 0; i < w * h; i++) {
    const k = weight[i];
    if (!k) continue;
    // its own light: brighter or darker than the frame's middle by the same factor
    // (a blown highlight is held back, or light oak turns yellow and matt black turns grey)
    const lift = Math.min(1.3, luma(data, i) / mid);
    for (let c = 0; c < 3; c++) {
      const v = Math.min(255, target[c] * lift);
      out[i * 4 + c] = Math.round(data[i * 4 + c] * (1 - k) + v * k);
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

/**
 * The frame as one unbroken band. Colour alone leaves holes: where the brass reflects a white
 * ceiling it is as pale as the glass, so the repainted frame broke there and its inner edge was
 * ragged (CON-408). So colour only measures how wide the frame is, all around the piece; the
 * median of its neighbours fills the holes, and every pixel from the outline to that width is frame.
 * @returns {Float32Array} 1 on the frame, 0 on the glass, a one-pixel ramp between
 */
export function frameBand(warm, alpha, w, h, max) {
  const d = depth(alpha, w, h, max + 2);
  const BINS = 360;
  let cx = 0, cy = 0, m = 0;
  for (let i = 0; i < w * h; i++) if (alpha[i] >= 128) { cx += i % w; cy += Math.floor(i / w); m++; }
  cx /= m; cy /= m;
  const bin = (i) => ((Math.atan2(Math.floor(i / w) - cy, (i % w) - cx) / (2 * Math.PI) + 1) % 1) * BINS;
  // in each direction, the frame's width is how many of its pixels are metal, over the outline's length there
  const area = new Float64Array(BINS), edge = new Float64Array(BINS);
  for (let i = 0; i < w * h; i++) {
    if (!d[i] || d[i] > max) continue;
    const b = Math.floor(bin(i)) % BINS;
    area[b] += warm[i];
    if (d[i] <= 3) edge[b] += 1 / 3;
  }
  const raw = Array.from(area, (a, b) => (edge[b] ? a / edge[b] : 0));
  const around = (list, b, k) => Array.from({ length: 2 * k + 1 }, (_, j) => list[(b + j - k + BINS) % BINS]);
  const median = raw.map((_, b) => around(raw, b, 20).sort((x, y) => x - y)[20]);
  const wide = median.map((_, b) => around(median, b, 12).reduce((x, y) => x + y, 0) / 25);
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (alpha[i] < 1) continue;
    const at = bin(i), b = Math.floor(at) % BINS, f = at - Math.floor(at);
    const width = wide[b] * (1 - f) + wide[(b + 1) % BINS] * f;
    out[i] = d[i] ? Math.min(1, Math.max(0, width + 1 - d[i])) : alpha[i] < 128 ? 1 : 0;
  }
  return out;
}

/** how far inside the outline each pixel is, in pixels (1 on the edge); 0 outside and deeper than `max` */
function depth(alpha, w, h, max) {
  const FAR = 1e6, d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    d[i] = alpha[i] < 128 ? 0 : x === 0 || x === w - 1 || i < w || i >= w * (h - 1) ? 1 : FAR;
  }
  const near = (i, j, step) => { if (d[j] + step < d[i]) d[i] = d[j] + step; };
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!d[i]) continue;
    near(i, i - 1, 1); near(i, i - w, 1); near(i, i - w - 1, Math.SQRT2); near(i, i - w + 1, Math.SQRT2);
  }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) {
    const i = y * w + x; if (!d[i]) continue;
    near(i, i + 1, 1); near(i, i + w, 1); near(i, i + w + 1, Math.SQRT2); near(i, i + w - 1, Math.SQRT2);
  }
  for (let i = 0; i < w * h; i++) if (d[i] > max) d[i] = 0;
  return d;
}

function luma(d, i) {
  return 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
}
