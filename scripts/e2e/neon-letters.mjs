// Reads every letter of every neon lettering, as a person would (CON-275): draws it with the real font,
// bends it into tubes with the real code (lib/neonPath.ts), and fails when a part of the letter has no tube
// (the m that lost a tooth). It also lists letters that come out close to each other (the g that read as a q).
// usage: node scripts/e2e/neon-letters.mjs        needs Chrome, no server; Node 22.18 or later (it loads .ts)
import { readFileSync } from "node:fs";
import { traceTubes } from "../../lib/neonPath.ts";
import { checker, open } from "./browser.mjs";

const PX = 150, PAD = 14;
const LATIN = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789éèêàçùï&"];
// joined letters and words: where strokes meet is where a tracer goes wrong
const WORDS = ["ae", "ea", "mm", "nn", "oe", "ry", "gy", "Interya", "maman", "mirror", "Bonne nuit", "Good Vibes", "élégance"];
const ARABIC = [..."ابتثجحخدذرزسشصضطظعغفقكلمنهوي"], ARABIC_WORDS = ["مرحبا بكم", "سلام", "قهوة الصفا", "رمضان كريم", "بيتي جميل"];
// drawn alike in any hand: a reader tells them apart by the word
const SAME = new Set(["Il", "lI", "O0", "0O", "Oo", "oO", "I1", "1I", "l1", "1l", "Ss", "sS", "Cc", "cC", "Vv", "vV", "Ww", "wW", "Xx", "xX", "Zz", "zZ", "Uu", "uU", "Kk", "kK", "Pp", "pP", "Yy", "yY", "Jj", "jJ", "o0", "0o", "z2", "2z", "Z2", "2Z"]);

/** drawn by the face itself as a blot no tube can follow; read by eye, it still reads */
const KNOWN = { natural: ["&"] };

const near = (on, w, h) => {
  const d = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < d.length; i++) if (on[i]) d[i] = 0;
  const step = (x, y, nb) => { const i = y * w + x; for (const [dx, dy, c] of nb) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) d[i] = Math.min(d[i], d[Y * w + X] + c); } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) step(x, y, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) step(x, y, [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]);
  return d;
};

/** the letter bent into tubes: the largest part left without one (in strokes squared), and its tube as a line */
function bend({ m, w, h }) {
  const { paths, stroke } = traceTubes(m, w, h), line = new Uint8Array(w * h);
  for (const p of paths) for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) * 2 + 1;
    for (let k = 0; k <= n; k++) { const x = Math.round(a[0] + ((b[0] - a[0]) * k) / n), y = Math.round(a[1] + ((b[1] - a[1]) * k) / n); if (x >= 0 && y >= 0 && x < w && y < h) line[y * w + x] = 1; }
  }
  const d = near(line, w, h), seen = new Uint8Array(w * h);
  let missing = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || seen[i] || d[i] <= stroke) continue;
    const patch = [i]; seen[i] = 1;
    for (let k = 0; k < patch.length; k++) for (const j of [patch[k] - 1, patch[k] + 1, patch[k] - w, patch[k] + w]) if (m[j] && !seen[j] && d[j] > stroke) { seen[j] = 1; patch.push(j); }
    missing = Math.max(missing, patch.length / stroke ** 2);
  }
  return { missing, line, d, w, h, stroke };
}
/**
 * how far apart two letters' tubes lie, in strokes, at their best sideways fit: the point of either that is
 * farthest from the other. An accent, a dot or an open loop counts in full; a mean would hide it.
 */
function apart(a, b) {
  let best = Infinity;
  for (let dx = -15; dx <= 15; dx += 3) {
    const one = (p, q, s) => { let far = 0; for (let i = 0; i < p.line.length; i++) if (p.line[i]) { const x = (i % p.w) + s, y = Math.floor(i / p.w); far = Math.max(far, x >= 0 && x < q.w && y < q.h ? q.d[y * q.w + x] : 40); } return far; };
    best = Math.min(best, Math.max(one(a, b, dx), one(b, a, -dx)));
  }
  return best / Math.max(a.stroke, b.stroke);
}

const { check, done } = checker();
const b = await open(900, 600);
await b.go("about:blank", { wait: 0 }).catch(() => {});
for (const [, id, file, weight] of readFileSync("components/neon/faces.ts", "utf8").matchAll(/const (\w+) = localFont\(\{ src: "[./]*(app\/fonts\/neon\/[\w-]+\.woff2)"(?:, weight: "(\d+)")?/g)) {
  const rtl = file.includes("arabic"), letters = rtl ? ARABIC : LATIN, all = [...letters, ...(rtl ? ARABIC_WORDS : WORDS)];
  const drawn = await b.ev(`(async()=>{document.fonts.clear();const f=new FontFace('F','url(data:font/woff2;base64,${readFileSync(file).toString("base64")})');await f.load();document.fonts.add(f);
    const font='${weight ?? 400} ${PX}px F',c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});g.font=font;
    // every letter on the same baseline and in the same height, so two letters can be laid over each other
    const ms=${JSON.stringify(all)}.map(t=>g.measureText(t)),up=Math.ceil(Math.max(...ms.map(m=>m.actualBoundingBoxAscent))),down=Math.ceil(Math.max(...ms.map(m=>m.actualBoundingBoxDescent)));
    return ${JSON.stringify(all)}.map((t,i)=>{c.width=Math.ceil(ms[i].actualBoundingBoxLeft+ms[i].actualBoundingBoxRight)+${2 * PAD};c.height=up+down+${2 * PAD};g.font=font;g.fillStyle='#fff';g.textAlign='left';g.fillText(t,${PAD}+ms[i].actualBoundingBoxLeft,${PAD}+up);
      const d=g.getImageData(0,0,c.width,c.height).data;let s='';for(let k=3;k<d.length;k+=4)s+=d[k]>127?1:0;return {w:c.width,h:c.height,s}})})()`);
  const bent = drawn.map((g) => bend({ w: g.w, h: g.h, m: Uint8Array.from(g.s, Number) }));
  const lost = all.filter((t, i) => bent[i].missing > 1 && !KNOWN[id]?.includes(t)).map((t) => `${t} ${bent[all.indexOf(t)].missing.toFixed(1)}`);
  check(!lost.length, `${id}: every letter and word has all its parts (${lost.join(", ") || "none missing"})`);
  const alike = [];
  for (let i = 0; i < letters.length; i++) for (let j = i + 1; j < letters.length; j++) {
    if (SAME.has(letters[i] + letters[j]) || Math.abs(bent[i].w - bent[j].w) > 30) continue;
    const gap = apart(bent[i], bent[j]);
    if (gap < 1) alike.push(`${letters[i]}=${letters[j]} ${gap.toFixed(1)}`);
  }
  // not a failure: h and k, or a and u, are close in many hands. For a person to read when a face changes.
  console.log(`  ${id}, letters close to each other: ${alike.join(", ") || "none"}`);
}
b.close();
process.exit(done());
