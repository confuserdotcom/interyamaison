// Times the studio's path-traced "realistic photo" (CON-28) in headless Chrome
// and saves the picture, so a person can look at it. Needs a running build:
//   node scripts/e2e/photo-time.mjs http://localhost:3112 1440 900 [out.jpg]
// Uses the same budget as the button (20 s / 256 samples on desktop,
// 12 s / 96 samples on phone) through the window.__studioPhoto test hook.
import { writeFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", out] = process.argv.slice(2);
const w = +W, h = +H;
const phone = w < 700;
const budget = phone ? { ms: 12000, samples: 96 } : { ms: 20000, samples: 256 };
const { check, done } = checker();
const b = await open(w, h);

await b.go(`${base}/fr/configurateur?r=living&s=arch&w=80&h=160&f=brass&l=back&fresh=1`);
for (let i = 0; i < 80 && !(await b.ev(`typeof window.__studioPhoto === 'function'`)); i++) await sleep(250);
check(await b.ev(`typeof window.__studioPhoto === 'function'`), `${w}px: the photo hook is there`);
await sleep(4000);

const r = await b.ev(`window.__studioPhoto(${JSON.stringify(budget)}).then(r=>({ms:r.ms,bytes:r.bytes,url:r.url}))`);
console.log(`${w}px: ${r.ms} ms, ${Math.round(r.bytes / 1024)} KB`);
check(r.bytes > 50_000, `${w}px: the photo is a real picture (over 50 KB)`);
check(r.ms < budget.ms + 10000, `${w}px: the photo stays within its budget plus 10 s`);
if (out) writeFileSync(out, Buffer.from(r.url.split(",")[1], "base64"));

b.close();
process.exit(done() ? 1 : 0);
