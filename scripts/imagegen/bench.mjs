/**
 * Benchmark the image studio on this computer: the same four jobs on each backend, timed,
 * with the GPU's peak memory and the product drift, pictures kept to look at.
 *
 *   npm run imagegen:bench                         every configured backend, 2 runs each
 *   npm run imagegen:bench -- --backend local --runs 3 --out C:\ai\bench
 *
 * The first local run includes loading the model from disk ("cold"); later runs are "warm".
 * Results go to <out>/<date>/results.json and summary.md, beside the pictures.
 *
 * Inputs are the repo's own pictures, so every run is comparable:
 *   remove   the bathroom render, "remove the mirror"          (instruction edit, 1 reference)
 *   swap     the bathroom + the Medina painting, nothing locked  (free reference edit, 2 references)
 *   place-*  on the wall "remove" cleared: the painting locked whole, and the round mirror with
 *            only its rim locked, so its glass reflects this room (place.mjs)
 */
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { backends, chain, settings } from "./config.mjs";
import { generate } from "./engine.mjs";
import { place } from "./place.mjs";
import { readPicture } from "./cli.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const runs = Number(opt("runs", 2));
const outDir = join(opt("out", "C:\\ai\\bench"), new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-"));
mkdirSync(outDir, { recursive: true });

const s = settings();
const all = backends(s);
const wanted = opt("backend", "");

const room = readPicture(join(repo, "public/catalog/test-renders/miroir-rond-led/room-1ac1f251a504.jpg"));
const paintingPhoto = readPicture(join(repo, "public/photos/tableau-medina.jpg"));
// the painting alone: its canvas, cropped from the shop photo (a rectangle, so fully opaque)
const painting = { mime: "image/png", bytes: new Uint8Array(await sharp(paintingPhoto.bytes).extract({ left: 112, top: 66, width: 1030, height: 1366 }).ensureAlpha().png().toBuffer()) };
// the round LED mirror, measured on the studio render: centre (996, 1244), radii 668 x 692
// (shot slightly from the side). `mirror` is the whole glass, the model's view of the product;
// `rim` is only its thin metal edge, the part locked, so the model paints this room's reflection
const mirrorSrc = readPicture(join(repo, "public/catalog/test-renders/miroir-rond-led/angle-863dc92198ad.jpg"));
const box = { left: 996 - 668, top: 1244 - 692, width: 2 * 668, height: 2 * 692 };
const shape = (svg) => Buffer.from(`<svg width="${box.width}" height="${box.height}">${svg}</svg>`);
const cutMirror = (svg) => sharp(mirrorSrc.bytes).extract(box).ensureAlpha().composite([{ input: shape(svg), blend: "dest-in" }]).png().toBuffer();
const mirror = { mime: "image/png", bytes: new Uint8Array(await cutMirror('<ellipse cx="668" cy="692" rx="668" ry="692" fill="#fff"/>')) };
const rim = { mime: "image/png", bytes: new Uint8Array(await cutMirror('<ellipse cx="668" cy="692" rx="661" ry="685" fill="none" stroke="#fff" stroke-width="14"/>')) };
writeFileSync(join(outDir, "input-painting.png"), painting.bytes);
writeFileSync(join(outDir, "input-mirror.png"), mirror.bytes);
writeFileSync(join(outDir, "input-mirror-rim.png"), rim.bytes);

// the place jobs start from the wall this backend cleared in "remove" (run 1), as in real use:
// clear the wall, then place the product. Until then (or if remove failed), the original room
let cleared = null;
const JOBS = [
  { id: "remove", kind: "edit", ask: () => ({ prompt: "Remove the round mirror from the wall. Leave the plain plastered wall where it was, with the same light. Change nothing else.", refs: [room], aspect: "16:9" }) },
  { id: "swap", kind: "edit", ask: () => ({ prompt: "Replace the round mirror on the wall with the painting from the second picture, hung at the same height, about 60 cm wide. Keep the painting exactly as it is. Change nothing else.", refs: [room, painting], aspect: "16:9" }) },
  { id: "place-painting", kind: "place", ask: () => ({ room: cleared ?? room, product: painting, box: { x: 0.42, y: 0.1, w: 0.16 }, what: "canvas painting, unframed, its edges wrapped", aspect: "16:9" }) },
  { id: "place-mirror", kind: "place", ask: () => ({ room: cleared ?? room, product: rim, look: mirror, box: { x: 0.4, y: 0.08, w: 0.2 }, what: "round backlit LED mirror with a thin metal rim; its glass reflects this room", aspect: "16:9" }) },
];

const results = [];
for (const b of all) {
  if (wanted && b.id !== wanted) continue;
  const ready = await b.ready();
  if (!ready.ok) {
    console.log(`${b.id}: skipped (${ready.why})`);
    continue;
  }
  const list = chain(s, all, b.id);
  cleared = null;
  for (const job of JOBS) {
    for (let run = 1; run <= runs; run++) {
      const vram = b.id === "local" ? watchVram() : null;
      const t0 = Date.now();
      let row;
      try {
        const ask = { ...job.ask(), seed: 1000 + run };
        const r = job.kind === "edit" ? await generate(ask, list) : await place(ask, list);
        const file = `${b.id === "local" ? s.localModel : b.id}-${job.id}-${run}.png`;
        writeFileSync(join(outDir, file), r.picture.bytes);
        if (r.raw) writeFileSync(join(outDir, file.replace(".png", "-raw.png")), r.raw);
        if (job.id === "remove" && run === 1) cleared = r.picture;
        row = { backend: b.id === "local" ? s.localModel : b.id, model: r.model, job: job.id, run, seconds: +((Date.now() - t0) / 1000).toFixed(1), drift: r.drift ?? null, file };
      } catch (e) {
        row = { backend: b.id === "local" ? s.localModel : b.id, job: job.id, run, error: String(e.message ?? e).slice(0, 300) };
      }
      if (vram) row.peakVramMiB = await vram.stop();
      results.push(row);
      console.log(JSON.stringify(row));
    }
  }
}

writeFileSync(join(outDir, "results.json"), JSON.stringify({ when: new Date().toISOString(), gpu: await gpuName(), runs, results }, null, 2));
const lines = ["| backend | job | run | seconds | peak VRAM (MiB) | drift | file |", "|---|---|---|---|---|---|---|"];
for (const r of results) lines.push(`| ${r.backend} | ${r.job} | ${r.run} | ${r.seconds ?? "error"} | ${r.peakVramMiB ?? ""} | ${r.drift ?? ""} | ${r.file ?? r.error} |`);
writeFileSync(join(outDir, "summary.md"), `${lines.join("\n")}\n`);
console.log(`\n${lines.join("\n")}\n\npictures and results in ${outDir}`);

/** samples the GPU's used memory every half second; the peak includes other programs (the screen, a browser) */
function watchVram() {
  let peak = 0;
  let stopped = false;
  const tick = () => execFile("nvidia-smi", ["--query-gpu=memory.used", "--format=csv,noheader,nounits"], (err, out) => {
    if (!err) peak = Math.max(peak, Number(out.trim()) || 0);
    if (!stopped) setTimeout(tick, 500);
  });
  tick();
  return { stop: async () => { stopped = true; return peak; } };
}

function gpuName() {
  return new Promise((r) => execFile("nvidia-smi", ["--query-gpu=name,memory.total,driver_version", "--format=csv,noheader"], (e, out) => r(e ? "unknown" : out.trim())));
}
