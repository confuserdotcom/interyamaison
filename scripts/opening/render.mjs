// Renders the catalogue's film (CON-368), « La rotonde », and encodes it for the web.
//   node scripts/opening/render.mjs [--frames 360] [--keep <frames dir>]
// Needs Chrome (CHROME=…, as the browser tests) and ffmpeg (FFMPEG=… or on the PATH).
// Writes public/opening/mirrors-16x9.{mp4,webp} and mirrors-4x5.{mp4,webp}: a 12 s loop, H.264 for
// every phone, and its first frame as the poster. The rotunda turns half a turn, which looks the same
// as where it started, so the loop has no seam (scripts/opening/scene.ts). Seeded: the same film every run.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";
import { open, sleep } from "../e2e/browser.mjs";

const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : d; };
const FRAMES = Number(arg("--frames", "360")); // 12 s at 30 fps: about 2 s for each piece to come out
const KEEP = arg("--keep", null);
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const OUT = "public/opening";
// the video is encoded smaller than the poster: the poster is sharp at once, the moving film needs less
const LOOKS = [
  { name: "mirrors-16x9", w: 1920, h: 1080, tall: false, video: [1280, 720] },
  { name: "mirrors-4x5", w: 1080, h: 1350, tall: true, video: [720, 900] },
];

const work = KEEP ?? mkdtempSync(join(tmpdir(), "opening-"));
mkdirSync(work, { recursive: true });
mkdirSync(OUT, { recursive: true });
await build({ entryPoints: ["scripts/opening/scene.ts"], bundle: true, format: "iife", outfile: join(work, "scene.js"), logLevel: "warning" });
// the painting in its niche is one of the atelier's own (lib/photos.ts: real, from its page)
// handed to the page as data: Chrome refuses a file-to-file image load that three.js asks cross-origin
// the photo shows the painting on the showroom wall: cropped to the painting and its wooden frame
const ART = await Promise.all([{ file: "tableau-plume-bleue.jpg", crop: { left: 139, top: 0, width: 948, height: 1212 } }].map(async ({ file, crop }) =>
  `data:image/jpeg;base64,${(await sharp(readFileSync(join("public/photos", file))).extract(crop).jpeg({ quality: 88 }).toBuffer()).toString("base64")}`));
writeFileSync(join(work, "index.html"), `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style><script src="scene.js"></script>`);

for (const look of LOOKS) {
  const dir = join(work, look.name);
  mkdirSync(dir, { recursive: true });
  const b = await open(look.w, look.h);
  await b.go(pathToFileURL(join(work, "index.html")).href, { wait: 1500 });
  await b.ev(`window.setup(${JSON.stringify({ w: look.w, h: look.h, tall: look.tall, art: ART })}).then(() => true)`);
  await sleep(500);
  const t0 = Date.now();
  for (let i = 0; i < FRAMES; i++) {
    const url = await b.ev(`window.frame(${i / FRAMES})`);
    writeFileSync(join(dir, `f${String(i).padStart(4, "0")}.png`), Buffer.from(url.split(",")[1], "base64"));
    if (i % 30 === 0) console.log(`${look.name}: frame ${i}/${FRAMES} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  b.close();

  // the poster is the first frame, at full size
  await sharp(join(dir, "f0000.png")).webp({ quality: 74 }).toFile(join(OUT, `${look.name}.webp`));
  const [vw, vh] = look.video;
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-framerate", "30", "-i", join(dir, "f%04d.png"),
    // 24 fps: as smooth as 30 for a slow turn; CRF 34 keeps both films near the 400 KB budget (CON-368)
    "-vf", `fps=24,scale=${vw}:${vh}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "veryslow", "-crf", "34",
    "-profile:v", "high", "-movflags", "+faststart", "-an", join(OUT, `${look.name}.mp4`)]);
  for (const ext of ["mp4", "webp"]) console.log(`${OUT}/${look.name}.${ext}: ${Math.round(statSync(join(OUT, `${look.name}.${ext}`)).size / 1024)} KB`);
}
if (!KEEP) rmSync(work, { recursive: true, force: true });
