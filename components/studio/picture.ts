import * as THREE from "three";

/**
 * A picture as a texture, decoded away from the page: an <img> is decoded at the moment the graphics
 * card takes it, on the main thread, and a slow computer froze for as long. Browsers that cannot
 * turn a bitmap over while decoding it (Safari before 17, Firefox before 98) keep the <img>.
 */
let able: Promise<boolean> | null = null;
const canFlip = () => (able ??= (async () => {
  if (typeof createImageBitmap !== "function") return false;
  try {
    // one dark pixel over a light one: turned over, the light one comes first. Read back from
    // plain memory: a canvas on the graphics card would stop the page while it answers
    const c = new OffscreenCanvas(1, 2), g = c.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 1, 1); g.fillStyle = "#fff"; g.fillRect(0, 1, 1, 1);
    const turned = await createImageBitmap(await c.convertToBlob(), { imageOrientation: "flipY" });
    g.drawImage(turned, 0, 0);
    return g.getImageData(0, 0, 1, 1).data[0] > 128;
  } catch { return false; }
})());

export async function loadPicture(url: string): Promise<THREE.Texture> {
  if (!(await canFlip())) return new THREE.TextureLoader().loadAsync(url);
  const bitmap = await new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }).loadAsync(url);
  const t = new THREE.Texture(bitmap);
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
