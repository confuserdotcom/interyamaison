// The ambiance pictures: one wood for two walls, frames and lights on the mirrors, each choice shown and taken further.
//   node scripts/e2e/looks.mjs http://localhost:3112 1440 900 fr
// SHOTS_DIR=<folder> keeps pictures.
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const { check, done } = checker();
const tag = `${W}px ${lang}`;
const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
const b = await open(+W, +H);
const see = (s) => b.ev(`${q(s)}.scrollIntoView({ block: "center", behavior: "instant" }); true`);
const shot = async (n, s) => { if (!process.env.SHOTS_DIR) return; await see(s); await sleep(900); await b.shot(join(process.env.SHOTS_DIR, `looks-${W}-${n}.png`)); };
const pick = (name, value) => b.click(`input[name="${name}"][value="${value}"]`);
/** the picture on show is this one, downloaded, and drawn over the rest */
const shows = (box, src) => b.wait(`(() => { const f = ${q(box)}; const i = f.querySelector('img[data-at="top"]'); return f.dataset.showing === ${JSON.stringify(src)} && i.complete && i.naturalWidth > 0 && decodeURIComponent(i.currentSrc).includes(${JSON.stringify(src)}) && getComputedStyle(i).opacity === "1"; })()`, 15000);

await b.go(`${base}/${lang}`, { wait: 2200 });
await see(".looks-walls");
check(await shows(".looks-entree", "/ambiance/entree-walnut.webp") && await shows(".looks-tv", "/ambiance/tv-walnut.webp"), `${tag}: the entrance and the TV wall open in walnut`);
await shot("noyer", ".looks-walls");
for (const wood of ["oak", "white", "black"]) {
  await pick("look-wood", wood);
  check(await shows(".looks-entree", `/ambiance/entree-${wood}.webp`) && await shows(".looks-tv", `/ambiance/tv-${wood}.webp`), `${tag}: ${wood} recolours both walls`);
  await shot(wood, ".looks-walls");
}
await b.click(".looks-bar .btn");
check(await b.wait(`${q('input[name="cp-wood"][value="black"]')}.checked && ${q(".cp-stage")}.getBoundingClientRect().top < innerHeight`, 8000), `${tag}: the button takes the wood to the wall the visitor draws`);

for (const shape of ["round", "arch", "capsule", "organic"]) {
  await pick("look-shape", shape);
  for (const frame of ["brass", "oak", "walnut", "black"]) {
    await pick("look-frame", frame);
    check(await shows('[data-look="frame"] .fade', `/ambiance/mirror-${shape}-${frame}.webp`), `${tag}: ${shape} mirror, ${frame} frame`);
  }
}
await shot("cadre", ".looks-pair");
const query = (look) => b.ev(`(() => { const u = new URL(${q(`[data-look="${look}"] .look-bar a`)}.href); return u.pathname + " " + ["s", "f", "k", "l"].map((k) => u.searchParams.get(k)).join(" "); })()`);
check((await query("frame")) === `/${lang}/configurateur organic black warm none`, `${tag}: the 3D link carries the shape and the frame (${await query("frame")})`);
for (const shape of ["round", "capsule"]) {
  await pick("look-lit", shape);
  for (const tone of ["warm", "neutral", "cool"]) {
    await pick("look-tone", tone);
    check(await shows('[data-look="light"] .fade', `/ambiance/mirror-${shape}-${tone === "warm" ? "brass" : tone}.webp`), `${tag}: ${shape} mirror, ${tone} light`);
  }
}
await shot("lumiere", '[data-look="light"]');
check((await query("light")) === `/${lang}/configurateur capsule brass cool back`, `${tag}: the 3D link carries the light (${await query("light")})`);
check(await b.ev(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.looks-bar .cp-pick, .look-bar .cp-pick, .look-bar a')].every((e) => e.getBoundingClientRect().height >= 44)`), `${tag}: nothing widens the page, every choice is 44 px`);
check(await b.ev(`[...document.querySelectorAll('.fade img[data-at="top"]')].every((i) => i.alt.length > 10) && /d’ambiance|Ambiance pictures/.test(${q(".looks-note")}.textContent)`), `${tag}: each picture is described, and the page says they are ambiance pictures`);

await b.go(`${base}/${lang}/catalogue/bois`, { wait: 1800 });
await see(".looks-trio"); await sleep(1500);
check(await b.ev(`!!${q(".looks-walls")} && [...document.querySelectorAll('.looks-trio img')].filter((i) => i.complete && i.naturalWidth).length >= 2`), `${tag}: the woodwork page shows them too, with three more pieces`);
await shot("trio", ".looks-trio");
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
b.close();
process.exit(done() ? 1 : 0);
