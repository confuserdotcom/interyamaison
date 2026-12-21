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
 * @param {{ margin?: number }} [o]  transparent margin kept around the product, in pixels
 * @returns {Promise<{ picture: import("./engine.mjs").Picture, coverage: number }>}
 */
export async function cutout(photo, comfy, o = {}) {
  const ready = await comfy.ready();
  if (!ready.ok) throw new GenError("local", `cutouts need ComfyUI: ${ready.why}`, true);
  // the photo as the camera wrote it, upright (phones store the rotation in EXIF)
  const upright = await sharp(photo.bytes).rotate().removeAlpha().png().toBuffer();
  const name = await comfy.upload({ bytes: new Uint8Array(upright), mime: "image/png" });
  const mask = await comfy.run(cutoutGraph(name));
  return applyMask(upright, mask.bytes, o.margin ?? 24);
}

/**
 * Puts a mask on a photo as its transparency and trims to the product plus a margin.
 * `coverage` is the share of the photo that is product: close to 0 or 1 means the remover
 * found nothing or everything, and the cutout needs a look.
 * @param {Buffer} photo  upright RGB @param {Uint8Array|Buffer} maskBytes  any picture, grey = opacity
 */
export async function applyMask(photo, maskBytes, margin = 24) {
  const { width, height } = await sharp(photo).metadata();
  const alpha = await sharp(maskBytes).resize(width, height, { fit: "fill" }).greyscale().extractChannel(0).raw().toBuffer();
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
