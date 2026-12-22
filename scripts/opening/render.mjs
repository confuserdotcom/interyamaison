// Renders the catalogue's mirror-cylinder film (CON-368) and encodes it for the web.
//   node scripts/opening/render.mjs [--frames 240] [--keep <frames dir>]
// Needs Chrome (CHROME=…, as the browser tests) and ffmpeg (FFMPEG=… or on the PATH).
// Writes public/opening/mirrors-16x9.{mp4,webp} and mirrors-4x5.{mp4,webp}: an 8 s loop at 30 fps,
// H.264 for every phone, and its first frame as the poster. The drum turns half a turn, which looks
// the same as where it started, so the loop has no seam. Seeded: the same film every run.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";
import { open, sleep } from "../e2e/browser.mjs";

const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : d; };
const FRAMES = Number(arg("--frames", "240")); // 8 s at 30 fps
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
writeFileSync(join(work, "index.html"), `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style><script src="scene.js"></script>`);

for (const look of LOOKS) {
  const dir = join(work, look.name);
  mkdirSync(dir, { recursive: true });
  const b = await open(look.w, look.h);
  await b.go(pathToFileURL(join(work, "index.html")).href, { wait: 1500 });
  await b.ev(`window.setup(${JSON.stringify({ w: look.w, h: look.h, tall: look.tall })}); true`);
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
    "-vf", `scale=${vw}:${vh}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "32",
    "-profile:v", "high", "-movflags", "+faststart", "-an", join(OUT, `${look.name}.mp4`)]);
  for (const ext of ["mp4", "webp"]) console.log(`${OUT}/${look.name}.${ext}: ${Math.round(statSync(join(OUT, `${look.name}.${ext}`)).size / 1024)} KB`);
}
if (!KEEP) rmSync(work, { recursive: true, force: true });
