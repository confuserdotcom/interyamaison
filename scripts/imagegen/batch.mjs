/**
 * Catalogue pictures in one command, on this laptop's GPU only:
 *
 *   npm run imagegen:batch -- C:\ai\shoots\december.json
 *   npm run imagegen:batch -- C:\ai\shoots\december.json --only miroir-rond-led   one product
 *   IMAGEGEN_LOCAL_MODEL=flux3-klein npm run imagegen:batch -- list.json --out flux   same list, other model
 *
 * The shoot list (a JSON file kept on this laptop, never in the repo) says which product photo
 * goes in which room at which catalogue size. For each shot the batch:
 *   1. cuts the product out of its photo (BiRefNet), once, cached beside the shoot;
 *   2. sizes and places it true to size (catalogue/sizes.csv, the room's measured wall);
 *   3. makes `variants` pictures with the product's pixels kept exact (place.mjs);
 *   4. files each in <out>/ready or <out>/check (drift above the limit), with report.csv.
 * Nothing is uploaded or published: the pictures are reviewed by a person, then go through
 * the catalogue's photo pipeline (docs/catalogue/RENDERS.md, ADR 0013).
 *
 * Shoot list (see docs/runbooks/imagegen.md for a full example):
 * {
 *   "out": "C:/ai/shoots/december", "aspect": "4:5", "variants": 2,
 *   "rooms": { "bain": { "photo": "C:/ai/rooms/bain.png", "widthCm": 250, "hang": [0.5, 0.3] } },
 *   "shots": [ { "product": "miroir-rond-led", "size": "60", "photo": "C:/ai/products/lune.jpg",
 *                "rooms": ["bain"], "what": "round backlit LED mirror", "lock": "edge" } ]
 * }
 * A wall seen at an angle: instead of "widthCm", give "wall": the four corners of a rectangle
 * on that wall (fractions of the photo: top-left, top-right, bottom-right, bottom-left) and its
 * real size, e.g. { "corners": [[0.1,0.2],[0.8,0.3],[0.8,0.7],[0.1,0.8]], "cm": [300, 150] };
 * "hang" is then the piece's centre as fractions of that rectangle. `npm run imagegen -- wall
 * --room photo.png` opens a page to click the corners.
 * "lock": "whole" (default) keeps every pixel of the product; "edge" only its frame, so a
 * mirror's glass reflects each room. "cut": "auto" (default, BiRefNet), "outline" (BiRefNet
 * filled to the outline), "rect", "ellipse", "capsule": the photo, cropped tightly to the
 * product, cut to that shape (exact, no GPU), or "frame": an organic mirror with a brass or gold
 * frame, its outline traced along the frame (no GPU; "outline" cut Sable's corner off), "glow":
 * a backlit mirror, its outline traced along the LED halo, or "fill": a bare-edged mirror on a
 * plain wall, the wall flooded in up to its edge (wavy ones too), or "none": the photo is already
 * a cutout (a PNG with transparency, e.g. a frame in another finish from `imagegen -- refinish`).
 * "draft": true shoots a piece that is not in the catalogue yet (no row in catalogue/sizes.csv):
 * its "size" is then just its width x height in cm. Its pictures are for looking at, never for
 * import: the product, its sizes and its price come first, from the owner.
 */
import "../catalogue/ts.mjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { z } from "zod";
import { readPicture } from "./cli.mjs";
import { comfyClient } from "./comfy.mjs";
import { backends, chain, settings } from "./config.mjs";
import { cutout, cutoutBy, edgeOnly, SHAPES } from "./cutout.mjs";
import { ASPECTS } from "./engine.mjs";
import { place } from "./place.mjs";
import { boxFor, parseSize, quadFor } from "./sizing.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const { readCsv } = await import("../../lib/admin/catalogueSheet.ts");

const frac = z.number().min(0).max(1);
// a wall's corner may be outside the photo (a ceiling line that leaves the frame): the wall page
// lets you click a quarter of the photo beyond each side
const corner = z.number().min(-0.25).max(1.25);
export const Shoot = z.object({
  out: z.string().min(1),
  aspect: z.enum(ASPECTS).default("4:5"),
  variants: z.number().int().min(1).max(8).default(2),
  rooms: z.record(z.string(), z.object({
    photo: z.string().min(1),
    // a wall facing the camera: how many cm of wall the photo's width shows
    widthCm: z.number().positive().optional(),
    // a wall at an angle: a rectangle on it, its corners in the photo and its real size
    wall: z.object({ corners: z.array(z.tuple([corner, corner])).length(4), cm: z.tuple([z.number().positive(), z.number().positive()]) }).optional(),
    hang: z.tuple([frac, frac]),
  }).refine((r) => (r.widthCm === undefined) !== (r.wall === undefined), { message: "give a room either widthCm (a wall facing the camera) or wall (a wall at an angle), not both" })),
  shots: z.array(z.object({
    product: z.string().min(1),
    size: z.string().min(1),
    photo: z.string().min(1),
    rooms: z.array(z.string()).min(1),
    what: z.string().min(1).max(200),
    lock: z.enum(["whole", "edge"]).default("whole"),
    // with lock "edge": the frame's width as a share of the product's width. Match the real
    // frame: a wider band takes in a strip of glass, and the model draws a second frame there
    edge: z.number().min(0.003).max(0.15).default(0.025),
    // how the product is cut out: "auto" (BiRefNet on the GPU) or a known shape of a tight crop
    // "outline": BiRefNet filled to the product's outline, for organic mirrors (the remover
    // sees through glass and keeps only the frame)
    cut: z.enum(["auto", "outline", "none", ...SHAPES]).default("auto"),
    prompt: z.string().max(1000).optional(),
    draft: z.boolean().default(false),
  })).min(1),
});

/**
 * The product's size without its cutout's empty border, as place() trims it. Not
 * sharp().trim().metadata(): metadata() describes the input file, border included, and the
 * product came out with the wrong proportions (squashed 1 % on an angled wall).
 * @param {Uint8Array} bytes
 */
export async function visibleSize(bytes) {
  const { info } = await sharp(bytes).trim().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height };
}

/**
 * A photo that is already a cutout: kept as it is, with the share of it that is product.
 * @param {import("./engine.mjs").Picture} photo
 */
export async function alreadyCut(photo) {
  const { data, info } = await sharp(photo.bytes).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (const a of data) if (a >= 128) n++;
  if (n === data.length) throw new Error(`"cut": "none" needs a cutout, a PNG with transparency around the product`);
  return { picture: { bytes: new Uint8Array(await sharp(photo.bytes).ensureAlpha().png().toBuffer()), mime: "image/png" }, coverage: n / (info.width * info.height) };
}

/** the catalogue's sizes, to check every shot names a size that exists */
export function catalogueSizes(csvText) {
  const [head, ...rows] = readCsv(csvText);
  const p = head.indexOf("product");
  const c = head.indexOf("size code");
  if (p < 0 || c < 0) throw new Error("sizes.csv has no 'product' or 'size code' column");
  return new Set(rows.filter((r) => r[p]).map((r) => `${r[p]}|${r[c]}`));
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: npm run imagegen:batch -- <shoot list.json> [--only <product>] [--out <folder>]");
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
  // the same list into another folder, e.g. one per model to compare them
  const outArg = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
  const shoot = Shoot.parse(JSON.parse(readFileSync(file, "utf8")));
  const base = dirname(resolve(file));
  const at = (p) => resolve(base, p);

  // check everything before the GPU starts: a typo found after an hour of pictures is an hour lost
  const sizes = catalogueSizes(readFileSync(join(repo, "catalogue/sizes.csv"), "utf8"));
  const problems = [];
  for (const s of shoot.shots) {
    if (s.draft) { try { parseSize(s.size); } catch { problems.push(`${s.product}: a draft's size is its width x height in cm, not "${s.size}"`); } }
    else if (!sizes.has(`${s.product}|${s.size}`)) problems.push(`${s.product}: no size "${s.size}" in catalogue/sizes.csv`);
    if (!existsSync(at(s.photo))) problems.push(`${s.product}: photo not found: ${s.photo}`);
    for (const r of s.rooms) if (!shoot.rooms[r]) problems.push(`${s.product}: unknown room "${r}"`);
  }
  for (const [id, r] of Object.entries(shoot.rooms)) if (!existsSync(at(r.photo))) problems.push(`room ${id}: photo not found: ${r.photo}`);
  if (problems.length) throw new Error(`the shoot list has problems, nothing was made:\n  ${problems.join("\n  ")}`);

  // local only: this batch never calls a cloud provider, whatever .env.local says
  const s = settings({ ...process.env, IMAGEGEN_BACKEND: "local" });
  const list = chain(s, backends(s), "local");
  const comfy = comfyClient({ url: s.comfyUrl });
  const ready = await comfy.ready();
  if (!ready.ok) throw new Error(`start C:\\ai\\start-comfy.bat first (${ready.why})`);

  const out = at(outArg ?? shoot.out);
  for (const d of ["ready", "check", "cutouts"]) mkdirSync(join(out, d), { recursive: true });
  const report = [["product", "size", "room", "variant", "file", "seconds", "drift", "folder"]];
  const t0 = Date.now();

  for (const shot of shoot.shots) {
    if (only && shot.product !== only) continue;
    // 1. the cutout, made once and kept: check it by eye in <out>/cutouts
    const cutFile = join(out, "cutouts", `${shot.product}.png`);
    if (!existsSync(cutFile)) {
      // a known shape is exact; otherwise BiRefNet, and for a mirror (its glass reads as
      // background to the remover) filled to the outline (fillHull)
      const c = shot.cut === "none"
        ? await alreadyCut(readPicture(at(shot.photo)))
        : SHAPES.includes(shot.cut)
        ? await cutoutBy(readPicture(at(shot.photo)), { shape: shot.cut })
        : await cutout(readPicture(at(shot.photo)), comfy, { fill: shot.cut === "outline" || shot.lock === "edge" ? "hull" : undefined });
      writeFileSync(cutFile, c.picture.bytes);
      // a cropped product photo is mostly product: a small share means the remover kept a
      // part (a mirror's frame, a reflection), and every picture from it would be wrong
      const low = c.coverage < 0.1 ? `  <- LOOK AT ${cutFile}: probably only part of the product (a mirror? use "cut": "outline" or a shape)` : "";
      console.log(`cutout  ${shot.product}: product is ${(c.coverage * 100).toFixed(0)} % of the photo${low}`);
    }
    const whole = readPicture(cutFile);
    const lock = shot.lock === "edge" ? await edgeOnly(whole, shot.edge) : whole;
    const meta = await visibleSize(whole.bytes);
    const { wCm } = parseSize(shot.size);

    for (const roomId of shot.rooms) {
      const room = shoot.rooms[roomId];
      const roomPic = readPicture(at(room.photo));
      const rm = await sharp(roomPic.bytes).rotate().metadata();
      // 2. true to size
      const where = room.wall
        ? { quad: quadFor(/** @type {any} */ (room), rm.width, rm.height, shoot.aspect, wCm, meta.width, meta.height) }
        : { box: boxFor(/** @type {any} */ (room), rm.width, rm.height, shoot.aspect, wCm, meta.width, meta.height) };
      for (let v = 1; v <= shoot.variants; v++) {
        // a draft is named so: it can never pass for a catalogue picture
        const name = `${shot.draft ? "draft-" : ""}${shot.product}-${shot.size}-${roomId}-${v}.png`;
        const t = Date.now();
        try {
          // 3. the picture, product kept exact
          const r = await place({ room: roomPic, product: lock, look: whole, ...where, aspect: shoot.aspect, what: shot.what, prompt: shot.prompt, seed: 7000 + v }, list);
          // 4. ready, or for a person to check
          const folder = r.driftWarn ? "check" : "ready";
          writeFileSync(join(out, folder, name), r.picture.bytes);
          report.push([shot.product, shot.size, roomId, String(v), name, ((Date.now() - t) / 1000).toFixed(1), String(r.drift), folder]);
          console.log(`${folder.padEnd(6)}  ${name}  drift ${r.drift}  ${((Date.now() - t) / 1000).toFixed(1)} s`);
        } catch (e) {
          report.push([shot.product, shot.size, roomId, String(v), name, "", "", `failed: ${String(e.message ?? e).slice(0, 160)}`]);
          console.log(`failed  ${name}: ${e.message ?? e}`);
        }
      }
    }
  }
  writeFileSync(join(out, "report.csv"), report.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n") + "\n");
  console.log(`\n${report.length - 1} pictures in ${((Date.now() - t0) / 60000).toFixed(1)} min. Look at ${join(out, "ready")} and ${join(out, "check")}, then report.csv.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  });
}
