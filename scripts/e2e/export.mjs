// Browser test for "Download the image" in the 3D configurator. Needs Google
// Chrome, ffmpeg/ffprobe and a running build:
//   node scripts/e2e/export.mjs http://localhost:3112 1440 900 [out-dir]
//   node scripts/e2e/export.mjs http://localhost:3112 390 844 [out-dir]
// Clicks the button with the mouse, as a person would, and checks the file
// that lands: its name, its size (2.5 times the view, at most 3000 px), that
// it holds a real picture, and that the cream strip is there only when asked.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", keep] = process.argv.slice(2);
const w = +W, h = +H;
const { check, done } = checker();
const dir = keep ?? mkdtempSync(join(tmpdir(), "export-"));
const b = await open(w, h);
await b.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dir });

await b.go(`${base}/fr/configurateur?r=living&s=arch&w=80&h=160&f=brass&l=back&fresh=1`);
for (let i = 0; i < 40 && !(await b.ev(`!!document.querySelector('.studio-view canvas')`)); i++) await sleep(250);
await sleep(4000);
const view = await b.ev(`(()=>{const r=document.querySelector('.studio-view canvas').getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)}})()`);

/** clicks, with the mouse, the element an expression finds, once a thumb has scrolled it up into the free part of the screen */
async function click(expr) {
  await b.ev(`(()=>{const el=${expr};if(el)el.scrollIntoView({block:'end'})})()`);
  await sleep(900);
  const at = await b.ev(`(()=>{const el=${expr};if(!el)return null;const r=el.getBoundingClientRect();const x=r.left+Math.min(r.width/2,60),y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return hit&&el.contains(hit)?{x,y}:null})()`);
  if (!at) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  return true;
}
const button = `[...document.querySelectorAll('.studio-export button')].find(e=>e.textContent.includes('Télécharger'))`;
const only = `[...document.querySelectorAll('.studio-export .chip')].find(e=>e.textContent.includes('Image seule'))`;

/** waits for a new finished .jpg in the download folder */
// up to 3 min: where 3D is drawn in software (a CI runner) the plain export alone takes 40 s or more
// at 1440 px; with a graphics card the file lands in about 4 s (CON-281)
async function landed(before) {
  for (let i = 0; i < 720; i++) {
    const f = readdirSync(dir).filter((n) => n.endsWith(".jpg") && !before.includes(n));
    if (f.length) { await sleep(300); return f[0]; }
    await sleep(250);
  }
  return null;
}
const probe = (file) => {
  const [pw, ph, codec] = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height,codec_name", "-of", "csv=p=0", file]).toString().trim().split(",").reverse();
  return { width: +ph, height: +pw, codec };
};
/** mean and spread of grey over a part of the picture, given as fractions */
function grey(file, [x, y, cw, ch]) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `crop=iw*${cw}:ih*${ch}:iw*${x}:ih*${y},scale=64:-1`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"]);
  let s = 0, q = 0;
  for (const v of raw) { s += v; q += v * v; }
  const m = s / raw.length;
  return { mean: m, sd: Math.sqrt(q / raw.length - m * m) };
}

/** the 3D view as it is on screen now, as grey levels */
async function screen() {
  const r = await b.send("Page.captureScreenshot", { format: "png" });
  const at = await b.ev(`(()=>{const c=document.querySelector('.studio-view canvas').getBoundingClientRect();const t=Math.max(0,c.top),bt=Math.min(innerHeight,c.bottom);return {x:Math.round(c.left),y:Math.round(t),w:Math.floor(c.width/2)*2,h:Math.floor((bt-t)/2)*2,cw:c.width,ch:c.height}})()`);
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `crop=${at.w}:${at.h}:${at.x}:${at.y},scale=160:100`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: Buffer.from(r.data, "base64") });
  return { raw, size: `${at.cw}x${at.ch}` };
}
const differ = (a, c) => a.raw.reduce((t, v, i) => t + Math.abs(v - c.raw[i]), 0) / a.raw.length;

const expectW = Math.round(Math.min(3000, Math.max(view.w, view.h) * 2.5) * view.w / Math.max(view.w, view.h));
const expectH = Math.round(Math.min(3000, Math.max(view.w, view.h) * 2.5) * view.h / Math.max(view.w, view.h));

// with the details strip
await b.ev(`(()=>{const el=${button};if(el)el.scrollIntoView({block:'end'})})()`);
// the view settled, its room set shown, before the picture the export must not change (CON-281)
await b.still({ set: true, max: 60000 });
const before = await screen();
const t0 = Date.now();
check(await click(button), "the download button is there and clickable");
const name = await landed([]);
check(name === "interya-arch-80x160.jpg", `a JPEG named after the mirror lands (${name}, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
// the many-light photo (CON-245), or, on a machine too slow for it (a CI runner draws without a graphics card), the plain export
const made = await b.ev(`window.__studioPhoto ?? null`);
// the plain export averages as many frames as fit in about 4 s: all eight on a graphics card, fewer
// where 3D is drawn in software, so the file lands in seconds there too (CON-307)
if (made?.failed) console.log(`(plain export: frames ${JSON.stringify(await b.ev("window.__studioFrames ?? null"))}, ms ${JSON.stringify(await b.ev("window.__studioExportMs ?? null"))})`);
check(!!made && (made.samples >= 48 || /too slow/.test(made.failed)), `the photo was made, or given up only for being too slow (${JSON.stringify(made)})`);
if (name) {
  const file = join(dir, name), p = probe(file);
  check(p.codec === "mjpeg", `it is a JPEG (${p.codec})`);
  check(Math.abs(p.width - expectW) <= 1, `2.5 times the view, at most 3000 px (${p.width} for a ${view.w} px view)`);
  check(p.height > expectH + 100, `with a strip under the picture (${p.height} tall, picture ${expectH})`);
  const pic = grey(file, [0, 0, 1, expectH / p.height]);
  check(pic.sd > 8 && pic.mean > 40 && pic.mean < 235, `the picture has detail, neither blank nor blown (mean ${pic.mean.toFixed(0)}, spread ${pic.sd.toFixed(1)})`);
  const strip = grey(file, [0, (expectH + 4) / p.height, 1, 1 - (expectH + 4) / p.height]);
  check(strip.mean > 200 && strip.sd > 4, `the strip is cream with writing on it (mean ${strip.mean.toFixed(0)}, spread ${strip.sd.toFixed(1)})`);
  check(readFileSync(file).length > 100_000, `a real high-definition file (${(readFileSync(file).length / 1e6).toFixed(2)} MB)`);
  if (!keep) rmSync(file); else execFileSync("mv", [file, join(dir, "with-strip.jpg")]);
}

// until the view has drawn itself again after the export (a fixed 0.8 s was too short on CI, CON-281)
await b.still({ max: 60000 });
const after = await screen();
check(after.size === before.size, `the view keeps its size on the page (${before.size} to ${after.size})`);
check(differ(before, after) < 2, `the view on screen is the same before and after (${differ(before, after).toFixed(2)})`);

// the picture alone
check(await click(only), "the image only switch can be turned on");
check(await click(button), "the download button works again");
const name2 = await landed(["with-strip.jpg"]);
if (name2) {
  const p = probe(join(dir, name2));
  check(Math.abs(p.width - expectW) <= 1 && Math.abs(p.height - expectH) <= 1, `image only: just the picture (${p.width} x ${p.height})`);
} else check(false, "image only: a file lands");

check(await b.ev(`!document.querySelector('.studio-export button').disabled`), "the button is ready again afterwards");
check(await b.ev(`!!document.querySelector('.studio-view canvas')`), "the 3D view is still there");
check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
if (!keep) rmSync(dir, { recursive: true, force: true });
process.exit(done() ? 1 : 0);
