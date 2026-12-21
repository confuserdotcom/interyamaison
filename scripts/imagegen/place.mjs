/**
 * "Keep the product exact": put a real product photo into a room and let the model do only
 * what it is good at, light and shadow, never the product itself.
 *
 * 1. The product cutout (a PNG with transparency) is placed on the room at a chosen box.
 * 2. The model is asked to blend it in: contact shadow, light, colour, grain.
 * 3. The product's own pixels are put back on top of the model's answer, so the frame, the
 *    lettering and the colours shown are the ones sold. Shadows and light around it stay.
 * 4. `drift` says how much the model had changed the product before step 3 (0 = untouched,
 *    1 = completely different). A high value means the model moved things: look at the
 *    picture before using it, and the caller may reject it automatically.
 *
 * A mirror: leave the glass transparent in the cutout, so only the frame is locked and the
 * model paints a reflection of the room. Pass the whole mirror as `look`: the model then sees
 * the real product, while only the frame's pixels are locked.
 */
import sharp from "sharp";
import { SIZES, GenError, generate } from "./engine.mjs";

/** above this the model changed the product enough that a person must look (measured in bench) */
export const DRIFT_WARN = 0.12;

/**
 * @param {{ room: import("./engine.mjs").Picture, product: import("./engine.mjs").Picture,
 *   look?: import("./engine.mjs").Picture, box: { x: number, y: number, w: number },
 *   aspect?: import("./engine.mjs").Aspect, what?: string, prompt?: string, seed?: number }} ask
 * @param {import("./engine.mjs").Backend[]} backends
 */
export async function place(ask, backends) {
  const aspect = ask.aspect ?? "4:5";
  const size = SIZES[aspect];
  if (!size) throw new GenError("request", `unknown aspect ${aspect}`);
  const [W, H] = size;
  const { x, y, w } = ask.box ?? {};
  if (![x, y, w].every((v) => typeof v === "number" && v >= 0 && v <= 1) || w <= 0) throw new GenError("request", "box needs x, y and w between 0 and 1");

  const room = await sharp(ask.room.bytes).rotate().resize(W, H, { fit: "cover" }).removeAlpha().png().toBuffer();
  const meta = await sharp(ask.product.bytes).metadata();
  if (!meta.hasAlpha) throw new GenError("request", "the product picture needs a transparent background (PNG with alpha)");
  const cut = await sharp(ask.product.bytes).trim().resize({ width: Math.max(8, Math.round(w * W)) }).png().toBuffer();
  const cm = await sharp(cut).metadata();
  const left = Math.round(x * W);
  const top = Math.round(y * H);
  if (left + cm.width > W || top + cm.height > H) throw new GenError("request", "the product does not fit in the room at that box: move it or make it smaller");

  // the product alone on a transparent canvas the size of the room: the layer that is locked
  const layer = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: cut, left, top }]).png().toBuffer();
  const comp = await sharp(room).composite([{ input: layer }]).png().toBuffer();
  // what the model studies: the whole product when the lock is only part of it (a mirror's frame)
  const productOnWhite = await sharp(ask.look?.bytes ?? cut).flatten({ background: "#ffffff" }).png().toBuffer();

  const prompt = placePrompt(ask.what, ask.prompt);

  const r = await generate({ prompt, refs: [{ bytes: comp, mime: "image/png" }, { bytes: productOnWhite, mime: "image/png" }], aspect, seed: ask.seed }, backends);

  // a cloud model may answer at another size: bring it back to the canvas the layer was made on
  const raw = await sharp(r.picture.bytes).resize(W, H, { fit: "fill" }).removeAlpha().png().toBuffer();
  const lock = await softEdge(layer);
  const drift = await driftOf(comp, raw, lock);
  const final = await sharp(raw).composite([{ input: lock }]).png().toBuffer();
  return { ...r, picture: { bytes: new Uint8Array(final), mime: "image/png" }, raw: new Uint8Array(raw), comp: new Uint8Array(comp), drift, driftWarn: drift > DRIFT_WARN };
}

/**
 * The instruction sent with a placement: the same words from the batch and from the ComfyUI
 * workflow (ui.mjs), so both make the same kind of picture.
 * @param {string} [what] what the product is, e.g. "round backlit LED mirror"
 * @param {string} [extra] anything to add, about light or mood
 */
export function placePrompt(what, extra) {
  const w = what?.trim() || "product";
  return [
    `The first picture shows a ${w} placed in a room. Make it look like a real photograph of the ${w} hanging in this room.`,
    `Keep the ${w} exactly as it is: same shape, size, position, colours, materials and details.`,
    "The second picture shows the product as photographed elsewhere: take only its shape, materials and colours from it, never its background or what its surfaces reflect there; anything shiny reflects this room.",
    "Add only what a camera would see: a soft, realistic contact shadow on the wall, the room's light falling on it, matching colour temperature, matching grain and focus.",
    "Change nothing else in the room.",
    extra?.trim() ?? "",
  ].filter(Boolean).join(" ");
}

/**
 * Mean colour difference inside the product, weighted by its transparency, 0..1.
 * Both pictures are softened first (σ 1.5 px): a thin part such as a mirror's 3 px rim moved
 * by half a pixel is not a change a person would see, but a redrawn product still is.
 * @param {Buffer} before @param {Buffer} after  same size, RGB @param {Buffer} layer  RGBA
 */
export async function driftOf(before, after, layer) {
  const [a, b, m] = await Promise.all([
    sharp(before).removeAlpha().blur(1.5).raw().toBuffer(),
    sharp(after).removeAlpha().blur(1.5).raw().toBuffer(),
    sharp(layer).extractChannel(3).raw().toBuffer(),
  ]);
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < m.length; i++) {
    const wgt = m[i] / 255;
    if (!wgt) continue;
    const d = Math.abs(a[i * 3] - b[i * 3]) + Math.abs(a[i * 3 + 1] - b[i * 3 + 1]) + Math.abs(a[i * 3 + 2] - b[i * 3 + 2]);
    sum += wgt * d;
    weight += wgt;
  }
  return weight ? Math.round((sum / weight / (3 * 255)) * 1000) / 1000 : 0;
}

/**
 * The lock layer with its edge pulled in by about a pixel and softened, so the restored
 * product meets the model's shadow without a hard line or a light halo.
 */
async function softEdge(layer) {
  const { width, height } = await sharp(layer).metadata();
  const rgb = await sharp(layer).removeAlpha().raw().toBuffer();
  const alpha = await sharp(layer).extractChannel(3).blur(1.2).linear(1.6, -0.6 * 255).raw().toBuffer();
  return sharp(rgb, { raw: { width, height, channels: 3 } }).joinChannel(alpha, { raw: { width, height, channels: 1 } }).png().toBuffer();
}
