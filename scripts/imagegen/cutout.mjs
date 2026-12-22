/**
 * Product cutouts: a product photo in, the same photo with a transparent background out,
 * ready for `place`.
 *
 * BiRefNet (MIT, runs in ComfyUI on this GPU) only decides which pixels are the product. The
 * product's own pixels never go through ComfyUI: the mask is applied here to the original
 * file, at its full size, so the colours in the cutout are the camera's, bit for bit.
 *
 * Check every cutout by eye before using it: a mirror reflecting a busy room, glass, or a
 * product the same colour as its background can confuse any background remover. `--mask`
 * takes a hand-made mask instead for those.
 */
import sharp from "sharp";
import { GenError } from "./engine.mjs";

export const CUTOUT_MODEL = "birefnet.safetensors";

/** the ComfyUI graph: the photo in, its foreground mask out as a grey picture */
export function cutoutGraph(image) {
  return {
    model: { class_type: "LoadBackgroundRemovalModel", inputs: { bg_removal_name: CUTOUT_MODEL } },
    img: { class_type: "LoadImage", inputs: { image } },
    // 1024 is the size BiRefNet was trained at; the mask is scaled back to the photo's size
    mask: { class_type: "RemoveBackground", inputs: { bg_removal_model: ["model", 0], image: ["img", 0], resolution: 1024 } },
    grey: { class_type: "MaskToImage", inputs: { mask: ["mask", 0] } },
    save: { class_type: "SaveImage", inputs: { images: ["grey", 0], filename_prefix: "imagegen/mask" } },
  };
}

/**
 * @param {import("./engine.mjs").Picture} photo
 * @param {ReturnType<typeof import("./comfy.mjs").comfyClient>} comfy
 * @param {{ margin?: number, fill?: "hull" }} [o]  margin: transparent margin kept around the product, in pixels
 * @returns {Promise<{ picture: import("./engine.mjs").Picture, coverage: number }>}
 */
export async function cutout(photo, comfy, o = {}) {
  // o.fill === "hull": the product is everything inside its outline (mirrors: see fillHull)
  const ready = await comfy.ready();
  if (!ready.ok) throw new GenError("local", `cutouts need ComfyUI: ${ready.why}`, true);
  // the photo as the camera wrote it, upright (phones store the rotation in EXIF)
  const upright = await sharp(photo.bytes).rotate().removeAlpha().png().toBuffer();
  const name = await comfy.upload({ bytes: new Uint8Array(upright), mime: "image/png" });
  const mask = await comfy.run(cutoutGraph(name));
  return applyMask(upright, mask.bytes, o.margin ?? 24, o.fill);
}

/**
 * Puts a mask on a photo as its transparency and trims to the product plus a margin.
 * `coverage` is the share of the photo that is product: close to 0 or 1 means the remover
 * found nothing or everything, and the cutout needs a look.
 * @param {Buffer} photo  upright RGB @param {Uint8Array|Buffer} maskBytes  any picture, grey = opacity
 * @param {number} [margin] @param {"hull"} [fill]  "hull": fill to the outline (fillHull)
 */
export async function applyMask(photo, maskBytes, margin = 24, fill) {
  const { width, height } = await sharp(photo).metadata();
  let alpha = await sharp(maskBytes).resize(width, height, { fit: "fill" }).greyscale().extractChannel(0).raw().toBuffer();
  if (fill === "hull") alpha = await fillHull(alpha, width, height);
  let sum = 0;
  for (const a of alpha) sum += a;
  const coverage = Math.round((sum / (alpha.length * 255)) * 1000) / 1000;
  if (coverage < 0.01) throw new GenError("cutout", "no product found in the photo: check it, or give a hand-made --mask");
  const rgba = await sharp(photo).joinChannel(alpha, { raw: { width, height, channels: 1 } }).png().toBuffer();
  // trim to what is visible, then give it back a little air so soft edges are not cut
  const trimmed = await sharp(rgba).trim({ threshold: 8 }).png().toBuffer({ resolveWithObject: true });
  const picture = await sharp(trimmed.data)
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png().toBuffer();
  return { picture: { bytes: new Uint8Array(picture), mime: "image/png" }, coverage };
}

/**
 * Only the outer band of a cutout stays opaque: the frame of a mirror, whatever its shape.
 * The band is `share` of the cutout's width (2.5 % is about the frame of our mirrors). The
 * inside becomes transparent, so the model paints what the glass reflects in each room.
 * @param {import("./engine.mjs").Picture} cut  a cutout with transparency
 */
export async function edgeOnly(cut, share = 0.025) {
  const { width, height } = await sharp(cut.bytes).metadata();
  const band = Math.max(2, Math.round(width * share));
  const alpha = await sharp(cut.bytes).extractChannel(3).raw().toBuffer();
  // erosion by about `band` pixels: blur the alpha, keep only what stays fully opaque. The mask
  // is padded with transparency first (by hand: sharp's extend adds channels to a one-channel
  // image): the blur copies the border outwards, so a product touching the picture's edge
  // would otherwise keep no frame along that edge
  const pad = band * 2;
  const pw = width + 2 * pad;
  const padded = Buffer.alloc(pw * (height + 2 * pad));
  for (let y = 0; y < height; y++) alpha.copy(padded, (y + pad) * pw + pad, y * width, (y + 1) * width);
  const blurred = await sharp(padded, { raw: { width: pw, height: height + 2 * pad, channels: 1 } }).blur(band / 2).extractChannel(0).raw().toBuffer(); // a raw one-channel input comes out of blur as 3 channels
  const inner = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) blurred.copy(inner, y * width, (y + pad) * pw + pad, (y + pad) * pw + pad + width);
  const ring = Buffer.alloc(alpha.length);
  for (let i = 0; i < alpha.length; i++) ring[i] = inner[i] >= 250 ? 0 : alpha[i];
  const rgb = await sharp(cut.bytes).removeAlpha().raw().toBuffer();
  const png = await sharp(rgb, { raw: { width, height, channels: 3 } }).joinChannel(ring, { raw: { width, height, channels: 1 } }).png().toBuffer();
  return { bytes: new Uint8Array(png), mime: "image/png" };
}

/**
 * Fills a mask to the convex hull of its outline. A background remover sees through a
 * mirror's glass (it is a picture of a room) and keeps only the frame, often with gaps; our
 * mirrors and canvases are convex, so "everything inside the outline" is the product. The
 * original mask is kept where it is softer than the hull, so the frame's edge stays smooth.
 * @param {Buffer} alpha  one byte per pixel
 */
export async function fillHull(alpha, width, height, threshold = 160) {
  // the outline: the leftmost and rightmost solid pixel of each row
  const pts = [];
  for (let y = 0; y < height; y++) {
    let l = -1;
    let r = -1;
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] >= threshold) {
        if (l < 0) l = x;
        r = x;
      }
    }
    if (l >= 0) pts.push([l, y], [r + 1, y], [l, y + 1], [r + 1, y + 1]);
  }
  if (pts.length < 3) return alpha;
  const hull = convexHull(pts);
  const svg = `<svg width="${width}" height="${height}"><polygon points="${hull.map((p) => p.join(",")).join(" ")}" fill="#fff"/></svg>`;
  const shape = await sharp(Buffer.from(svg)).extractChannel(3).raw().toBuffer();
  const out = Buffer.alloc(alpha.length);
  for (let i = 0; i < alpha.length; i++) out[i] = Math.max(alpha[i], shape[i]);
  return out;
}

/** Andrew's monotone chain: the convex hull of [x, y] points, in order */
export function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** shapes a product can be cut to without a background remover: exact for a tight crop */
export const SHAPES = ["rect", "ellipse", "capsule", "frame", "glow", "fill"];

/**
 * A mask from a known shape filling the photo: crop the photo tightly to the product first.
 * For mirrors and canvases this is exact where a background remover is not (it sees through
 * a mirror's glass, and finds nothing in a photo that is all painting).
 * @param {"rect"|"ellipse"|"capsule"} shape
 */
export async function shapeMask(width, height, shape) {
  const r = Math.min(width, height) / 2;
  const el = {
    rect: `<rect width="${width}" height="${height}" fill="#fff"/>`,
    ellipse: `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${width / 2}" ry="${height / 2}" fill="#fff"/>`,
    capsule: `<rect width="${width}" height="${height}" rx="${r}" ry="${r}" fill="#fff"/>`,
  }[shape];
  if (!el) throw new GenError("cutout", `shape must be one of ${SHAPES.join(", ")}`);
  return sharp(Buffer.from(`<svg width="${width}" height="${height}" style="background:#000">${el}</svg>`)).flatten({ background: "#000" }).png().toBuffer();
}

/**
 * A cutout without the GPU: from a known shape, or from a hand-made mask (white = product).
 * @param {import("./engine.mjs").Picture} photo
 * @param {{ shape?: "rect"|"ellipse"|"capsule", mask?: import("./engine.mjs").Picture, margin?: number }} o
 */
export async function cutoutBy(photo, o) {
  const upright = await sharp(photo.bytes).rotate().removeAlpha().png().toBuffer();
  const { width, height } = await sharp(upright).metadata();
  const traced = { frame: frameMask, glow: glowMask, fill: fillMask }[o.shape ?? ""];
  const mask = o.mask ? o.mask.bytes : traced ? await traced(upright) : await shapeMask(width, height, o.shape);
  return applyMask(upright, mask, o.margin ?? 24);
}

/**
 * An organic mirror with a brass or gold frame: its outline is the outermost brass pixel in
 * every direction from its centre, smoothed. Neither the background remover (it sees through
 * glass) nor filling its outline (straight lines across the gaps: Sable lost a corner) gets
 * this shape right; the frame itself does. Warm frames only: `warm` is red minus blue, 46 to
 * 64 on Sable's brass against at most 27 on a wall in warm shade.
 * @param {Buffer} photo  upright RGB
 * @returns {Promise<Buffer>} a mask picture, white = product
 */
export async function frameMask(photo, { warm = 42, rays = 720, smooth = 7 } = {}) {
  const { data, info } = await sharp(photo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const brass = (x, y) => { const i = (y * w + x) * 3; return data[i] - data[i + 2] >= warm; };
  // the centre: the middle of the brass pixels
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (brass(x, y)) { sx += x; sy += y; n++; }
  if (n < 50) throw new GenError("cutout", "no brass or gold frame found: this cut is for warm metal frames on a plain wall");
  const cx = sx / n, cy = sy / n;
  // the outermost brass pixel along each ray
  const far = Math.hypot(w, h);
  const r = new Float64Array(rays);
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
    for (let d = 0; d < far; d += 0.5) {
      const x = Math.round(cx + dx * d), y = Math.round(cy + dy * d);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      if (brass(x, y)) r[k] = d;
    }
  }
  const found = r.filter((d) => d > 0).length;
  if (found < rays / 2) throw new GenError("cutout", "the frame was found in under half the directions: give a hand-made --mask");
  return rayOutline(w, h, cx, cy, r, smooth);
}


/**
 * The mask inside an outline found along rays from (cx, cy): r[k] is the distance found on ray
 * k of r.length (0: nothing found), filled from its neighbours, then smoothed.
 * @param {Float64Array} r
 */
function rayOutline(w, h, cx, cy, r, smooth, { reject = 0 } = {}) {
  const rays = r.length;
  // reject: a ray further than this fraction from the outline around it (the median of the
  // 61 rays around) found something else, a light in the glass or a plant before the edge,
  // and is filled from its neighbours like a ray that found nothing
  if (reject) {
    const wide = Float64Array.from(r, (_, k) => {
      const near = [];
      for (let j = -30; j <= 30; j++) { const v = r[(k + j + rays) % rays]; if (v > 0) near.push(v); }
      near.sort((p, q) => p - q);
      return near.length ? near[near.length >> 1] : 0;
    });
    for (let k = 0; k < rays; k++) if (r[k] > 0 && Math.abs(r[k] - wide[k]) > reject * wide[k]) r[k] = 0;
  }
  // a ray that found nothing (glare on a frame, a light reflected at the edge): the outline between its nearest neighbours
  for (let k = 0; k < rays; k++) {
    if (r[k] > 0) continue;
    let a = k, b = k;
    while (r[(a - 1 + rays) % rays] === 0) a--;
    while (r[(b + 1) % rays] === 0) b++;
    const ra = r[(a - 1 + rays) % rays], rb = r[(b + 1) % rays];
    r[k] = ra + ((rb - ra) * (k - a + 1)) / (b - a + 2);
  }
  // a median over neighbouring rays (a stray warm speck does not count), then a short average
  // (a frame is a smooth curve: no bumps from glare)
  const med = new Float64Array(rays);
  for (let k = 0; k < rays; k++) {
    const near = [];
    for (let j = -smooth; j <= smooth; j++) near.push(r[(k + j + rays) % rays]);
    near.sort((p, q) => p - q);
    med[k] = near[smooth];
  }
  const outline = [];
  for (let k = 0; k < rays; k++) {
    let sum = 0;
    for (let j = -3; j <= 3; j++) sum += med[(k + j + rays) % rays];
    const d = sum / 7 + 0.5;
    const a = (k / rays) * 2 * Math.PI;
    outline.push(`${(cx + Math.cos(a) * d).toFixed(1)},${(cy + Math.sin(a) * d).toFixed(1)}`);
  }
  const svg = `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#000"/><polygon points="${outline.join(" ")}" fill="#fff"/></svg>`;
  return sharp(Buffer.from(svg)).blur(0.6).png().toBuffer();
}

/** luminance of an RGB picture, lightly blurred (a JPEG's speckle is not an edge) */
async function lightOf(photo) {
  const { data, info } = await sharp(photo).removeAlpha().greyscale().blur(1.2).raw().toBuffer({ resolveWithObject: true });
  return { L: data, w: info.width, h: info.height };
}

/**
 * A backlit mirror without a frame (an LED strip behind the glass): its edge is where the dark
 * glass meets the bright halo on the wall, the outermost strong dark-to-bright step on each
 * ray from the centre of the crop. Further out the halo only fades, so nothing outside the edge
 * steps up as much. Crop the photo tightly around the halo's inner edge first.
 * @param {Buffer} photo  upright RGB
 * @returns {Promise<Buffer>} a mask picture, white = product
 */
export async function glowMask(photo, { rays = 720, smooth = 7, step = 3 } = {}) {
  const { L, w, h } = await lightOf(photo);
  const cx = w / 2, cy = h / 2;
  const r = new Float64Array(rays);
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
    const line = [];
    for (let d = 0; ; d++) {
      const x = Math.round(cx + dx * d), y = Math.round(cy + dy * d);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      line.push(L[y * w + x]);
    }
    // the edge is the step up that leads into the halo: the brightest stretch of the ray,
    // staying bright for a few pixels. A bright reflection in the glass (a window, a lamp)
    // steps up too, but falls again or never reaches the halo's light.
    let top = 0;
    for (const v of line) top = Math.max(top, v);
    let best = 0;
    for (let d = step; d + step + 8 < line.length; d++) {
      const up = line[d + step] - line[d - step];
      if (up < 12 || up <= best) continue;
      let low = 255;
      for (let j = d + step; j <= d + step + 8; j++) low = Math.min(low, line[j]);
      if (low >= top * 0.92) { best = up; r[k] = d; }
    }
  }
  const found = r.filter((d) => d > 0).length;
  if (found < rays / 2) throw new GenError("cutout", "no glowing edge found in half the directions: this cut is for backlit mirrors, cropped around the glow");
  return rayOutline(w, h, cx, cy, r, smooth, { reject: 0.06 });
}

/**
 * A mirror whose edge is a thin line against a plain wall (a bare polished edge, a fine metal
 * frame), even a deeply wavy one: the wall is flooded in from the crop's border, a step at a
 * time, and stops at the line (a step larger than `tol` per channel). Each row is then one
 * span from its first to its last pixel the flood did not reach, so a reflection of the same
 * wall inside the glass, which the flood may enter through a gap, stays in. Rays from the
 * centre cannot follow deep waves on a tall mirror: they kept wall in every trough.
 * Crop the photo tightly, with a little plain wall on every side.
 * @param {Buffer} photo  upright RGB
 * @returns {Promise<Buffer>} a mask picture, white = product
 */
export async function fillMask(photo, { tol = 4, rows = 4 } = {}) {
  const { data, info } = await sharp(photo).removeAlpha().blur(0.7).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const wall = new Uint8Array(w * h);
  const todo = [];
  for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1);
  for (const i of todo) wall[i] = 1;
  while (todo.length) {
    const i = /** @type {number} */ (todo.pop()), x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const j = Y * w + X;
      if (wall[j]) continue;
      const near = Math.abs(data[j * 3] - data[i * 3]) + Math.abs(data[j * 3 + 1] - data[i * 3 + 1]) + Math.abs(data[j * 3 + 2] - data[i * 3 + 2]);
      if (near < tol * 3) { wall[j] = 1; todo.push(j); }
    }
  }
  // each row's span, its ends a median over neighbouring rows (a twig or a speck is not the edge)
  const L = new Float64Array(h).fill(-1), R = new Float64Array(h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!wall[y * w + x]) { if (L[y] < 0) L[y] = x; R[y] = x; }
  const med = (a, k) => {
    const v = [];
    for (let j = -rows; j <= rows; j++) { const t = a[Math.min(h - 1, Math.max(0, k + j))]; if (t >= 0) v.push(t); }
    v.sort((p, q) => p - q);
    return v.length ? v[v.length >> 1] : -1;
  };
  const mask = Buffer.alloc(w * h);
  let n = 0;
  for (let y = 0; y < h; y++) {
    const l = med(L, y), r = med(R, y);
    if (l < 0 || r - l < w * 0.1) continue; // a speck of a row, not the mirror
    for (let x = Math.ceil(l); x <= r; x++) { mask[y * w + x] = 255; n++; }
  }
  if (n < w * h * 0.2) throw new GenError("cutout", "the wall flooded into the mirror: crop it with plain wall all round, or give a hand-made --mask");
  return sharp(mask, { raw: { width: w, height: h, channels: 1 } }).blur(0.6).png().toBuffer();
}
