// Gives every ambiance picture of the newer pieces its dark mode (CON-167). The site relights a picture in the browser: a warm
// shade is laid over the daylight photo, and a mask keeps the lamps and the light they throw on the wall. For the first
// pieces the masks were drawn by hand (public/lighting/*.svg); here they are read from the picture itself, so a new
// picture is never left in full daylight on a dark page.
//   node scripts/photos/evening.mjs          after adding or replacing a picture in public/catalog/pieces
// Writes public/lighting/pieces/<picture>.webp and lib/shop/eveningPieces.json: 1 the picture has lamps, 0 it has none.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { NEW_PIECES } from "../../lib/shop/newPieces.ts";
import { SETS } from "./../catalogue/mirror-sets.mjs";
import { SHAPES } from "./../catalogue/mirror-shapes.mjs";

const DIR = "public/catalog/pieces", OUT = "public/lighting/pieces", W = 224, H = 280;
/** sold with their light, so it is on in every view */
const LIT = ["mur-tv-complet", "entree-demi-lune-bois", "vitre-niche", ...Object.keys(SETS).filter((s) => SETS[s].lit), ...Object.keys(SHAPES).filter((s) => SHAPES[s].light)];
const slugOf = (name) => NEW_PIECES.filter((s) => name === s || name.startsWith(`${s}-`)).sort((a, b) => b.length - a.length)[0];
const ramp = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const list = {};
for (const file of readdirSync(DIR).sort()) {
  const name = file.replace(/\.jpg$/, ""), slug = slugOf(name);
  if (!slug || !file.endsWith(".jpg")) continue;
  const lit = LIT.includes(slug) || name.endsWith("-led");
  list[name] = lit ? 1 : 0;
  if (!lit) continue;
  // a neutral light is hard to tell from a white wall: its picture is the warm one with the lamp recoloured, so it borrows its mask
  const from = name.replace(/-neutral$/, "");
  const px = await sharp(`${DIR}/${from}.jpg`).resize(W, H, { fit: "cover" }).removeAlpha().raw().toBuffer();
  const lamp = Buffer.alloc(W * H);
  // how far a pixel is brighter and warmer than the daylight wall
  for (let i = 0; i < W * H; i++) { const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]; lamp[i] = 255 * ramp((r + g) / 2, 200, 234) * ramp(r - b, 40, 80); }
  const blur = async (s, k) => (await sharp(lamp, { raw: { width: W, height: H, channels: 1 } }).blur(s).linear(k, 0).toColourspace("b-w").raw().toBuffer());
  const [edge, spill] = [await blur(2.2, 1.7), await blur(13, 3.2)];
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) rgba[i * 4 + 3] = Math.round(255 * (1 - 0.92 * (edge[i] / 255)) * (1 - 0.74 * (spill[i] / 255)));
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 70, alphaQuality: 80 }).toFile(`${OUT}/${name}.webp`);
}
writeFileSync("lib/shop/eveningPieces.json", `${JSON.stringify(list, null, 1)}\n`);
console.log(`${Object.keys(list).length} pictures, ${Object.values(list).filter(Boolean).length} with lamps`);
