// Furnished vs lived-in, from the studio's own camera, for every room set (CON-48).
//
//   node scripts/e2e/decor.mjs http://localhost:3121 1440 900 [shots-dir] [room-or-layout ...]
//   node scripts/e2e/decor.mjs http://localhost:3121 390 844 [shots-dir]
//
// For each layout (room x style) it opens the studio twice, once furnished (dc=styled) and once
// lived in (dc=lived), takes the view, and measures how different the two pictures are: the
// share of the view that changes visibly: a pixel counts when one of its colour channels moves
// by more than STEP of 255. Colour, not grey: a rust towel on brown wood has almost the same grey.
// A cloth hanging under the mirror scores 1.2 to 2.6%; before CON-48 the best set scored 0.8%
// (a few small props nobody noticed), most 0%. On a phone the chips at the bottom are left out.
// With a shots-dir it saves both pictures and a side-by-side, to check by eye.
//
// Test rebuilt sets before they are published: build with NEXT_PUBLIC_ROOMS_BASE=/rooms/.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

// a pixel counts as changed when a colour channel moves by more than STEP (0-255)
const STEP = 24;
// percent of the view; above the best score before CON-48 (0.8%)
const MIN = 1;

const [base, W = "1440", H = "900", shots, ...only] = process.argv.slice(2);
const w = +W, h = +H;
// layouts/<room>.json is the moderne set, layouts/<room>-<style>.json the others
const layouts = readdirSync(join(import.meta.dirname, "..", "rooms", "layouts"))
  .map((f) => f.replace(/\.json$/, ""))
  .map((id) => { const [room, style = "moderne"] = id.split("-"); return { id, room, style }; })
  .filter((l) => !only.length || only.includes(l.id) || only.includes(l.room));
const { check, done } = checker();
const b = await open(w, h);
if (shots) mkdirSync(shots, { recursive: true });

// the part of the view a visitor sees: on the phone layout (900 px and under) the light, measures
// and "see them in the room" chips run across its bottom, so only what is above them counts (CON-63)
const onScreen = () => b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');if(!c)return null;const r=c.getBoundingClientRect();const q=innerWidth<=900&&document.querySelector('.studio-view .studio-quick');const t=Math.max(0,r.top),bt=Math.min(innerHeight,r.bottom,q?q.getBoundingClientRect().top:Infinity);return {x:Math.round(r.left),y:Math.round(t),w:Math.floor(r.width/2)*2,h:Math.floor((bt-t)/2)*2}})()`);

/** the view as a small RGB picture (160 px wide), through ffmpeg */
function grey(png, at) {
  return execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `crop=${at.w}:${at.h}:${at.x}:${at.y},scale=160:-2`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], { input: png });
}

async function view(l, decor) {
  await b.go(`${base}/fr/configurateur?r=${l.room}&st=${l.style}&dc=${decor}&fresh=1`, { wait: 0 });
  for (let i = 0; i < 40 && !(await onScreen()); i++) await sleep(250);
  // the set streams in and fades up; the lived-in pieces fade with it
  await b.still({ set: true });
  let res;
  for (let i = 0; i < 4 && !res?.data; i++) { if (i) await sleep(800); res = await b.send("Page.captureScreenshot", { format: "png" }); }
  const at = await onScreen();
  if (!res?.data || !at || at.h < 100) throw new Error(`could not capture ${l.id} ${decor}`);
  const png = Buffer.from(res.data, "base64");
  if (shots) writeFileSync(join(shots, `${l.id}-${decor}-${w}.png`), png);
  return { png, at, raw: grey(png, at) };
}

const rows = [];
for (const l of layouts) {
  const a = await view(l, "styled");
  const z = await view(l, "lived");
  let changed = 0;
  for (let i = 0; i < a.raw.length; i += 3) {
    if (Math.max(Math.abs(a.raw[i] - z.raw[i]), Math.abs(a.raw[i + 1] - z.raw[i + 1]), Math.abs(a.raw[i + 2] - z.raw[i + 2])) > STEP) changed++;
  }
  const diff = (100 * changed) / (a.raw.length / 3);
  rows.push([l.id, diff]);
  check(diff >= MIN, `${l.id}: lived-in differs from furnished (${diff.toFixed(2)}% of the view changed, needs ${MIN}%)`);
  if (shots) {
    // furnished on the left, lived in on the right
    const crop = `crop=${a.at.w}:${a.at.h}:${a.at.x}:${a.at.y},scale=720:-2`;
    const sa = join(shots, `${l.id}-styled-${w}.png`), sz = join(shots, `${l.id}-lived-${w}.png`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", sa, "-i", sz, "-filter_complex", `[0]${crop}[a];[1]${crop}[b];[a][b]hstack`, join(shots, `${l.id}-pair-${w}.jpg`)]);
  }
}
console.log("\n" + rows.map(([id, d]) => `${id.padEnd(18)} ${d.toFixed(2)}%`).join("\n"));
if (b.errors.length) console.log("page errors:", b.errors.slice(0, 5));
b.close();
process.exit(done() ? 1 : 0);
