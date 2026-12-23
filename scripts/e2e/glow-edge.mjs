// The light a back-lit mirror or a neon throws on the wall has no visible edge (CON-288).
// Takes the same evening view of a mirror with the light on and off: the difference is what the light adds.
// Going outwards it must fade to nothing, not stop at a line. The corner shading used to come
// back all at once at the rim of the light, which drew a circle on the wall round a mirror and a
// straight line under a neon. Needs ffmpeg and the room sets (docs/runbooks/testing.md).
//   node scripts/e2e/glow-edge.mjs http://localhost:3112 1440 900 [folder for the pictures]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H;
const { check, done } = checker();
const b = await open(w, h);
// one quality step for every picture, with the finishing passes on: they draw the shading
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__studioTier = 1;" });
await b.init(`Object.defineProperty(Navigator.prototype,"connection",{configurable:true,get:()=>({effectiveType:"4g",saveData:false,downlink:10,rtt:50})})`);
await b.init(`document.addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent=".promo-banner{display:none}";document.head.append(s)})`);

/** the evening view of `q` as grey levels, one byte a pixel */
async function evening(q, name) {
  await b.go(`${base}/fr/configurateur?${q}&r=living&fresh=1`, { wait: 0 });
  await b.wait("!!document.querySelector('.studio-quick .chip-select select')");
  // CI draws in software: a view still settling compares a half-lit wall with a dark one (CON-281)
  await b.still({ set: true, quiet: 500, max: 60000 });
  await b.ev(`(()=>{const el=document.querySelector('.studio-quick .chip-select select');const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(el,'evening');el.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await b.still({ max: 60000 });
  const { data } = await b.send("Page.captureScreenshot", { format: "png" });
  if (shots) writeFileSync(join(shots, `${name}-${w}.png`), Buffer.from(data, "base64"));
  return execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: Buffer.from(data, "base64"), maxBuffer: 1e8 });
}

/** what the light adds at each distance from the mirror's centre, averaged over the arc from a0 to a1 degrees (0 = right, 90 = down) */
function profile(on, off, [cx, cy], from, to, a0, a1) {
  const out = [];
  for (let r = from; r <= to; r++) {
    let sum = 0, n = 0;
    for (let a = a0; a <= a1; a += 0.5) {
      const x = Math.round(cx + r * Math.cos((a * Math.PI) / 180)), y = Math.round(cy + r * Math.sin((a * Math.PI) / 180));
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      sum += on[y * w + x] - off[y * w + x]; n++;
    }
    out.push(n ? sum / n : 0);
  }
  return out;
}
/** what the light still adds `px` before the place where it ends: near 0 for a fade, high for an edge */
function ending(p, px) {
  let end = p.length;
  while (end > 0 && p[end - 1] < 0.3) end--;
  return Math.max(0, p[end - px] ?? 0);
}

try {
  const on = await evening("s=round&w=80&h=80&f=none&l=back&k=warm", "lit");
  const off = await evening("s=round&w=80&h=80&f=none&l=none&k=warm", "dark");
  // the bright rim gives the mirror's place and size on this screen; only the 3D view counts, the options differ too
  const view = await b.ev("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()");
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = Math.max(0, view[1]); y < Math.min(h, view[3]); y++) for (let x = Math.max(0, view[0]); x < Math.min(w, view[2]); x++) {
    if (on[y * w + x] - off[y * w + x] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const half = (x1 - x0) / 2;
  check(half > 20 && half < w / 4, `${w}px: the back light shows on the wall (${Math.round(2 * half)} px wide)`);
  // low on the right, where the console shades the wall: that is where the circle showed
  const p = profile(on, off, [(x0 + x1) / 2, (y0 + y1) / 2], Math.round(half * 1.2), Math.round(half * 2), 25, 40);
  if (process.env.DEBUG) console.log(Math.round(half), p.map((v) => v.toFixed(1)).join(" "));
  const last = ending(p, Math.max(3, Math.round(half * 0.04)));
  check(last < 3, `${w}px: the light fades out with no edge (${last.toFixed(1)} grey levels just before it ends)`);
} finally {
  await b.close();
}
process.exit(done() ? 1 : 0);
