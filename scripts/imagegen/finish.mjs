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
  const weight = new Float32Array(w * h);
  let sum = 0, n = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 8 || deep[i] > 0) continue;
    weight[i] = metal(data[i * 4], data[i * 4 + 2]);
    if (weight[i] > 0.99) { sum += luma(data, i); n++; }
  }
  if (n < 50) throw new Error("no warm metal frame near the outline: this repaints a brass or gold frame");
  const mid = sum / n;
  const out = Buffer.from(data);
  for (let i = 0; i < w * h; i++) {
    const k = weight[i];
    if (!k) continue;
    // its own light: brighter or darker than the frame's middle by the same factor
    const lift = luma(data, i) / mid;
    for (let c = 0; c < 3; c++) {
      const v = Math.min(255, target[c] * lift);
      out[i * 4 + c] = Math.round(data[i * 4 + c] * (1 - k) + v * k);
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

function luma(d, i) {
  return 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
}
