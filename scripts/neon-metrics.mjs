// Writes lib/neon/metrics.ts: how wide each letter of each neon lettering is, and how far it rises
// and drops, so a sign's height can follow its words (CON-275). Run it after changing a font:
//   CHROME=/path/to/chrome node scripts/neon-metrics.mjs          writes the table
//   CHROME=/path/to/chrome node scripts/neon-metrics.mjs --check  fails when the table is out of date
import { readFileSync, writeFileSync } from "node:fs";
import { open } from "./e2e/browser.mjs";

const faces = readFileSync("components/neon/faces.ts", "utf8");
const CHARS = " !\"#&'()+,-./0123456789:?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÀÂÇÈÉÊËÎÏÔÙÛàâçèéêëîïôœùûüñ’";
// Arabic letters change shape: alone, first, middle and last in a joined run. ﻻ stands for lam and alef
// written as one; the last three are the stretch, the space and the thin space (lib/neon/spacing.ts).
const ARABIC = "ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيپچڤگﻻ٠١٢٣٤٥٦٧٨٩،؟!0123456789\u0640 \u200A";
// a letter the face lacks is drawn in some other font, another one on each computer: it gets the width of an
// unknown letter instead (UNKNOWN in lib/neon/size.ts). Found by asking twice, with two different stand-ins.
const STAND_INS = ["quicksand-300-latin", "playpen-sans-arabic", "poiret-one-latin"].map((f) => readFileSync(`app/fonts/neon/${f}.woff2`).toString("base64"));
const LOAD = (font) => `document.fonts.clear();for(const [n,d] of ${JSON.stringify(STAND_INS.map((d, i) => [`S${i}`, d]))}.concat([['F','${font}']])){const f=new FontFace(n,'url(data:font/woff2;base64,'+d+')');await f.load();document.fonts.add(f)}
    const has=(t)=>{const x=document.createElement('canvas').getContext('2d');const w=['S0','S1','S2'].map(k=>{x.font='1000px F, '+k+', monospace';const m=x.measureText(t);return [m.width,m.actualBoundingBoxAscent,m.actualBoundingBoxRight].map(Math.round).join()});return w.every(v=>v===w[0])};`;
const b = await open(600, 400);
await b.go("about:blank", { wait: 0 }).catch(() => {});
const rows = [], arabic = [];
for (const [, id, file, weight] of faces.matchAll(/const (\w+) = localFont\(\{ src: "[./]*(app\/fonts\/neon\/[\w-]+-latin\.woff2)"(?:, weight: "(\d+)")?/g)) {
  const font = readFileSync(file).toString("base64");
  // four characters a letter: its width in base 36 (1/100 em), then its rise and its drop in steps of 5/100 em
  rows.push(`  ${id}: ${JSON.stringify(await b.ev(`(async()=>{${LOAD(font)}
    const g=document.createElement('canvas').getContext('2d');g.font='${weight ?? 400} 1000px F, sans-serif';const d=(n)=>Math.max(0,Math.min(35,Math.round(n))).toString(36);
    return [...${JSON.stringify(CHARS)}].map(c=>{if(!has(c))return '1ee1';const m=g.measureText(c);return Math.max(0,Math.round(m.width/10)).toString(36).padStart(2,'0')+d(m.actualBoundingBoxAscent/50)+d(m.actualBoundingBoxDescent/50)}).join('')})()`))},`);
}
for (const [, id, file] of faces.matchAll(/const (\w+) = localFont\(\{ src: "[./]*(app\/fonts\/neon\/[\w-]+-arabic\.woff2)"/g)) {
  const font = readFileSync(file).toString("base64");
  // ten characters a letter: its four widths (alone, first, middle, last), then the most it rises and drops
  arabic.push(`  ${id}: ${JSON.stringify(await b.ev(`(async()=>{${LOAD(font)}
    const g=document.createElement('canvas').getContext('2d');g.font='400 1000px F, sans-serif';g.direction='rtl';const J='\\u200D',d=(n)=>Math.max(0,Math.min(35,Math.round(n))).toString(36);
    return [...${JSON.stringify(ARABIC)}].map(c=>{const t=c==='ﻻ'?'لا':c,m=[t,t+J,J+t+J,J+t].map(x=>g.measureText(x));if(!has(t))return '1e1e1e1ee1';return m.map(x=>Math.max(0,Math.round(x.width/10)).toString(36).padStart(2,'0')).join('')+d(Math.max(...m.map(x=>x.actualBoundingBoxAscent))/50)+d(Math.max(...m.map(x=>x.actualBoundingBoxDescent))/50)}).join('')})()`))},`);
}
b.close();
const out = `// Written by scripts/neon-metrics.mjs from the font files: do not edit by hand.
export const METRIC_CHARS = ${JSON.stringify(CHARS)};
/** four characters a letter: width (base 36, 1/100 em), rise and drop (base 36, 5/100 em) */
export const METRICS = {
${rows.join("\n")}
} as const;
export const ARABIC_CHARS = ${JSON.stringify(ARABIC).replace("\u200A", "\\u200A")};
/** ten characters a letter: width alone, first, middle and last (base 36, 1/100 em), most rise and drop (5/100 em) */
export const ARABIC_METRICS = {
${arabic.join("\n")}
} as const;
`;
if (process.argv.includes("--check")) {
  // two computers may round a width differently: one step either way is the same table
  const rowsOf = (t) => [...t.replace(/\r/g, "").matchAll(/^ {2}(\w+): "(.*)",$/gm)].map(([, id, v]) => ({ id, v }));
  const kept = readFileSync("lib/neon/metrics.ts", "utf8"), [was, now] = [rowsOf(kept), rowsOf(out)];
  const rest = (t) => t.replace(/\r/g, "").replace(/^ {2}\w+: ".*",$/gm, "");
  const cells = (v, arabicRow) => v.match(arabicRow ? /(..)(..)(..)(..)(.)(.)/g : /(..)(.)(.)/g).flatMap((c) => c.match(arabicRow ? /(..)(..)(..)(..)(.)(.)/ : /(..)(.)(.)/).slice(1).map((n) => parseInt(n, 36)));
  const close = (a, z, ar) => a.length === z.length && cells(a, ar).every((n, i) => Math.abs(n - cells(z, ar)[i]) <= 1);
  const same = rest(kept) === rest(out) && was.length === now.length && was.every((r, i) => r.id === now[i].id && close(r.v, now[i].v, i >= rows.length));
  console.log(same ? "neon metrics are up to date" : "lib/neon/metrics.ts is out of date: run node scripts/neon-metrics.mjs");
  process.exit(same ? 0 : 1);
}
writeFileSync("lib/neon/metrics.ts", out);
console.log(`lib/neon/metrics.ts: ${rows.length} letterings, ${out.length} bytes`);
process.exit(0);
