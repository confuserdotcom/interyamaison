/**
 * Batch pictures to catalogue pictures, on this laptop's GPU only:
 *
 *   npm run imagegen:deliver -- C:\ai\shoots\catalogue\out --to C:\ai\shoots\catalogue\batch [--with-check]
 *
 * Reads every shoot output folder under the first folder (each made by `imagegen:batch` from a
 * shoot list named <piece>[-<look>]-45 or -169), and for each shot keeps the version with the
 * least drift among those in ready/. With --with-check, those in check/ too, each named in the
 * output so a person looks at it: a backlit mirror's halo always reads as drift (every LED
 * picture of 21 and 22 Dec 2026 was in check/ and right by eye). Then:
 *   1. upscales it four times (Real-ESRGAN x4plus in ComfyUI), blends in 20 % of a plain Lanczos
 *      resize (keeps the wall's grain, docs/catalogue/RENDERS.md) and crops it to the catalogue's
 *      size: 2000 x 2500 (4:5) or 2400 x 1350 (16:9), JPEG;
 *   2. for a studio packshot, also cuts the close-up (shot "macro") from the upscaled picture: the
 *      right half of the piece, its edge and how it meets the wall, 1840 x 2300;
 *   3. writes <to>/batch.json in the format of docs/catalogue/RENDERS.md, source "ai", for the
 *      catalogue's products only. Draft pieces (not in the catalogue yet) go to <to>/drafts/.
 * Then `node scripts/catalogue/import-batch.mjs <to>` checks the batch against the live products.
 * Uploading it (--upload) needs the database keys and the owner's yes; nothing here uploads.
 */
import "../catalogue/ts.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { comfyClient } from "./comfy.mjs";
import { settings } from "./config.mjs";

export const UPSCALER = "RealESRGAN_x4plus.pth";
export const OUT = { "4:5": [2000, 2500], "16:9": [2400, 1350] };
/** the close-up: a 4:5 crop of the upscaled packshot, centred on this point (fractions) */
export const MACRO = { w: 1840, h: 2300, at: [0.7, 0.47] };

/**
 * What a batch file says about a picture, from the folder and file names the batch writes:
 * folder <piece>[-<look>]-45|-169, file [draft-]<product>-<size>-<room>-<version>.png.
 * The room says the shot: "studio" a packshot, "angle" an angle, "room-..." a room. A packshot
 * or an angle shows the look only (it cannot tell sizes apart, RENDERS.md); a room its size too.
 * @returns {{ draft: boolean, product: string, size: string, shot: "packshot"|"angle"|"room", look: string|null, version: number, aspect: "4:5"|"16:9" } | null}
 */
export function describe(folder, file) {
  const f = /^(.+?)(?:-(45|169))$/.exec(folder);
  const m = /^(draft-)?(.+)-([0-9x]+)-(studio|angle|room-[0-9x]+)-(\d+)\.png$/.exec(file);
  if (!f || !m) return null;
  const pieceLook = f[1].split("-");
  return {
    draft: Boolean(m[1]),
    product: m[2],
    size: m[3],
    shot: m[4] === "studio" ? "packshot" : m[4] === "angle" ? "angle" : "room",
    look: pieceLook.length > 1 ? pieceLook.slice(1).join("-") : null,
    version: Number(m[5]),
    aspect: f[2] === "169" ? "16:9" : "4:5",
  };
}

/** the choices a picture shows, as the batch format wants them */
export function showsOf(d) {
  const s = {};
  if (d.shot === "room") s.size = d.size;
  if (d.look) s.finish = d.look;
  return s;
}

/** report.csv of one folder: file name to drift */
function drifts(dir) {
  const map = new Map();
  if (!existsSync(join(dir, "report.csv"))) return map;
  const rows = readFileSync(join(dir, "report.csv"), "utf8").trim().split("\n").slice(1).map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")));
  for (const r of rows) map.set(r[4], Number(r[6]));
  return map;
}

function upscaleGraph(image) {
  return {
    img: { class_type: "LoadImage", inputs: { image } },
    model: { class_type: "UpscaleModelLoader", inputs: { model_name: UPSCALER } },
    up: { class_type: "ImageUpscaleWithModel", inputs: { upscale_model: ["model", 0], image: ["img", 0] } },
    save: { class_type: "SaveImage", inputs: { images: ["up", 0], filename_prefix: "imagegen/up" } },
  };
}

/** the catalogue size from the x4 picture, with 20 % of a plain resize of the original blended in */
export async function finish(original, x4, [w, h]) {
  const cover = { width: w, height: h, fit: /** @type {const} */ ("cover"), kernel: /** @type {const} */ ("lanczos3") };
  const a = await sharp(x4).removeAlpha().resize(cover).raw().toBuffer();
  const b = await sharp(original).removeAlpha().resize(cover).raw().toBuffer();
  const out = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) out[i] = Math.round(a[i] * 0.8 + b[i] * 0.2);
  return sharp(out, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
}

/** the close-up of a packshot, cut from the x4 picture */
export async function macro(x4) {
  const { width, height } = await sharp(x4).metadata();
  const left = Math.round(Math.min(width - MACRO.w, Math.max(0, MACRO.at[0] * width - MACRO.w / 2)));
  const top = Math.round(Math.min(height - MACRO.h, Math.max(0, MACRO.at[1] * height - MACRO.h / 2)));
  return sharp(x4).removeAlpha().extract({ left, top, width: MACRO.w, height: MACRO.h }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
}

async function main() {
  const args = process.argv.slice(2);
  const src = args.find((a) => !a.startsWith("--"));
  const to = args.includes("--to") ? args[args.indexOf("--to") + 1] : null;
  if (!src || !to) throw new Error("usage: npm run imagegen:deliver -- <folder of batch outputs> --to <batch folder>");
  const folders = args.includes("--with-check") ? ["ready", "check"] : ["ready"];
  const comfy = comfyClient({ url: settings(process.env).comfyUrl, timeoutMs: 600_000 });
  const ready = await comfy.ready();
  if (!ready.ok) throw new Error(`start C:\\ai\\start-comfy.bat first (${ready.why})`);
  mkdirSync(join(to, "drafts"), { recursive: true });

  // the best ready version of each shot
  const best = new Map();
  for (const folder of readdirSync(src)) {
    const dir = join(src, folder);
    const drift = drifts(dir);
    for (const kept of folders) {
      if (!existsSync(join(dir, kept))) continue;
      for (const file of readdirSync(join(dir, kept))) {
        const d = describe(folder, file);
        if (!d) continue;
        const key = `${d.product}|${d.shot}|${JSON.stringify(showsOf(d))}`;
        const score = drift.get(file) ?? 1;
        if (!best.has(key) || score < best.get(key).score) best.set(key, { ...d, file: join(dir, kept, file), kept, score });
      }
    }
  }

  const items = [];
  const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  for (const p of [...best.values()].sort((a, b) => a.file.localeCompare(b.file))) {
    const original = readFileSync(p.file);
    const name = await comfy.upload({ bytes: new Uint8Array(original), mime: "image/png" });
    const x4 = Buffer.from((await comfy.run(upscaleGraph(name))).bytes);
    const pics = [{ shot: p.shot, bytes: await finish(original, x4, OUT[p.aspect]) }];
    if (p.shot === "packshot") pics.push({ shot: "macro", bytes: await macro(x4) });
    for (const pic of pics) {
      const shows = showsOf(p);
      const file = `${p.product}-${pic.shot}${shows.size ? `-${shows.size}` : ""}${shows.finish ? `-${shows.finish}` : ""}.jpg`;
      writeFileSync(join(to, p.draft ? "drafts" : "", file), pic.bytes);
      const { width, height } = await sharp(pic.bytes).metadata();
      if (!p.draft) items.push({ file, slug: p.product, shot: pic.shot, shows, source: "ai", w: width, h: height, sha256: createHash("sha256").update(pic.bytes).digest("hex"), inputs: p.file.replaceAll("\\", "/") });
      console.log(`${p.draft ? "draft  " : "picture"} ${file}  (from ${p.file}, drift ${p.score}${p.kept === "check" ? ", LOOK AT IT" : ""})`);
    }
  }
  writeFileSync(join(to, "batch.json"), JSON.stringify({ pipeline: "interya-flux-place", version: "1.0.0", at, items }, null, 2) + "\n");
  console.log(`\n${items.length} catalogue pictures in ${resolve(to)}, batch.json written. Check them: node scripts/catalogue/import-batch.mjs ${to}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  });
}
