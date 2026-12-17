// Writes lib/neon/metrics.ts: how wide each letter of each neon lettering is, and how far it rises
// and drops, so a sign's height can follow its words (CON-275). Run it after changing a font:
//   CHROME=/path/to/chrome node scripts/neon-metrics.mjs          writes the table
//   CHROME=/path/to/chrome node scripts/neon-metrics.mjs --check  fails when the table is out of date
import { readFileSync, writeFileSync } from "node:fs";
import { open } from "./e2e/browser.mjs";

const faces = readFileSync("components/neon/faces.ts", "utf8");
const CHARS = " !\"#&'()+,-./0123456789:?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÀÂÇÈÉÊËÎÏÔÙÛàâçèéêëîïôœùûüñ’♥";
// Arabic letters change shape: alone, first, middle and last in a joined run. ﻻ stands for lam and alef
// written as one; the last three are the stretch, the space and the thin space (lib/neon/spacing.ts).
const ARABIC = "ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيپچڤگﻻ٠١٢٣٤٥٦٧٨٩،؟!0123456789\u0640 \u200A";
const b = await open(600, 400);
await b.go("about:blank", { wait: 0 }).catch(() => {});
const rows = [], arabic = [];
for (const [, id, file, weight] of faces.matchAll(/const (\w+) = localFont\(\{ src: "[./]*(app\/fonts\/neon\/[\w-]+-latin\.woff2)"(?:, weight: "(\d+)")?/g)) {
  const font = readFileSync(file).toString("base64");
  // four characters a letter: its width in base 36 (1/100 em), then its rise and its drop in steps of 5/100 em
  rows.push(`  ${id}: ${JSON.stringify(await b.ev(`(async()=>{document.fonts.clear();const f=new FontFace('F','url(data:font/woff2;base64,${font})');await f.load();document.fonts.add(f);
    const g=document.createElement('canvas').getContext('2d');g.font='${weight ?? 400} 1000px F, sans-serif';const d=(n)=>Math.max(0,Math.min(35,Math.round(n))).toString(36);
    return [...${JSON.stringify(CHARS)}].map(c=>{const m=g.measureText(c);return Math.max(0,Math.round(m.width/10)).toString(36).padStart(2,'0')+d(m.actualBoundingBoxAscent/50)+d(m.actualBoundingBoxDescent/50)}).join('')})()`))},`);
}
for (const [, id, file] of faces.matchAll(/const (\w+) = localFont\(\{ src: "[./]*(app\/fonts\/neon\/[\w-]+-arabic\.woff2)"/g)) {
  const font = readFileSync(file).toString("base64");
  // ten characters a letter: its four widths (alone, first, middle, last), then the most it rises and drops
  arabic.push(`  ${id}: ${JSON.stringify(await b.ev(`(async()=>{document.fonts.clear();const f=new FontFace('F','url(data:font/woff2;base64,${font})');await f.load();document.fonts.add(f);
    const g=document.createElement('canvas').getContext('2d');g.font='400 1000px F, sans-serif';g.direction='rtl';const J='\\u200D',d=(n)=>Math.max(0,Math.min(35,Math.round(n))).toString(36);
    return [...${JSON.stringify(ARABIC)}].map(c=>{const t=c==='ﻻ'?'لا':c,m=[t,t+J,J+t+J,J+t].map(x=>g.measureText(x));return m.map(x=>Math.max(0,Math.round(x.width/10)).toString(36).padStart(2,'0')).join('')+d(Math.max(...m.map(x=>x.actualBoundingBoxAscent))/50)+d(Math.max(...m.map(x=>x.actualBoundingBoxDescent))/50)}).join('')})()`))},`);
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
  const same = readFileSync("lib/neon/metrics.ts", "utf8").replace(/\r/g, "") === out;
  console.log(same ? "neon metrics are up to date" : "lib/neon/metrics.ts is out of date: run node scripts/neon-metrics.mjs");
  process.exit(same ? 0 : 1);
}
writeFileSync("lib/neon/metrics.ts", out);
console.log(`lib/neon/metrics.ts: ${rows.length} letterings, ${out.length} bytes`);
process.exit(0);
