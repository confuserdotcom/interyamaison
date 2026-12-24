// The home page's window onto the 3D studio, and the language one tap away (CON-454):
//   node scripts/e2e/door.mjs http://localhost:3112 390 844 fr
// Orders nothing. SHOTS_DIR=<folder> keeps pictures.
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const { check, done } = checker();
const tag = `${W}px ${lang}`, phone = +W < 900, other = lang === "fr" ? "en" : "fr";
const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
const world = q(".s3d-world"), frame = q(".s3d-frame"), inside = `${frame}.contentWindow`, insideDoc = `${frame}.contentDocument`;
const b = await open(+W, +H);
const shot = async (n) => process.env.SHOTS_DIR && b.shot(join(process.env.SHOTS_DIR, `${W}-${n}.png`));

await b.go(`${base}/${lang}`, { wait: 2500 });
check(await b.ev(`!${frame} && document.querySelectorAll("canvas").length === 0`), `${tag}: the first screen loads no 3D`);
check(await b.ev(`document.documentElement.scrollWidth <= innerWidth`), `${tag}: nothing widens the page`);

// near the section, the studio itself loads behind its picture, then moves
await b.ev(`${q(".s3d-holder")}.scrollIntoView({ block: "center", behavior: "instant" }); true`);
await shot("porte-image");
check(await b.wait(`${world}.dataset.ready === "true"`, 90000), `${tag}: the live view takes the picture's place`);
await sleep(1200); await shot("porte-vivante");
const drawn = `${inside}.__studioDrawn.last`;
const t0 = await b.ev(drawn);
check(await b.wait(`${drawn} > ${t0}`, 8000), `${tag}: it moves by itself`);
check(await b.ev(`localStorage.getItem("interya.design.last") === null && !${insideDoc}.querySelector(".studio-panel")?.checkVisibility({ visibilityProperty: true })`), `${tag}: shut, it keeps no design and shows the room alone`);
await b.ev(`scrollTo({ top: 0, behavior: "instant" }); true`);
// what was still arriving (the finer furniture) is drawn first, then nothing
let rest = false;
for (let i = 0; i < 12 && !rest; i++) { await sleep(700); const t = await b.ev(drawn); await sleep(1500); rest = (await b.ev(drawn)) === t; }
check(rest, `${tag}: off screen it rests`);

// the way in: the same view, grown to the whole screen, nothing loaded again
await b.ev(`${q(".s3d-holder")}.scrollIntoView({ block: "center", behavior: "instant" }); ${inside}.__same = 1; true`); await sleep(600);
const y = await b.ev("scrollY"), url = await b.ev("location.href");
await b.click(".s3d-enter");
await sleep(350); await shot("porte-entree");
check(await b.wait(`${world}.dataset.stage === "open"`, 12000), `${tag}: a tap goes in`);
await sleep(1800); await shot("porte-ouverte");
check(await b.ev(`${inside}.__same === 1 && (() => { const r = ${world}.getBoundingClientRect(), c = ${insideDoc}.querySelector("canvas").getBoundingClientRect(); return r.left === 0 && r.top === 0 && Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2 && c.width > innerWidth * 0.6; })()`), `${tag}: it fills the screen, the same 3D as before`);
check(await b.ev(`${insideDoc}.documentElement.dataset.door === "open" && ${insideDoc}.querySelector(".studio-panel").getBoundingClientRect().width > 300 && ${insideDoc}.documentElement.scrollWidth <= innerWidth && ${insideDoc}.querySelector(".studio-panel").checkVisibility({ visibilityProperty: true })`), `${tag}: the choices are there`);
check(await b.ev(`document.activeElement === ${q(".s3d-leave")} && ${q(".s3d-leave")}.getBoundingClientRect().height >= 44 && !!${q(".wood")}.closest("[data-door-inert]")`), `${tag}: the way out has the focus, the page behind is out of reach`);
check(await b.ev(`(() => { const l = ${q(".s3d-leave")}.getBoundingClientRect(); return [...${insideDoc}.querySelectorAll(".studio-view button, .studio-view a, .studio-view select")].filter((e) => e.checkVisibility({ visibilityProperty: true })).every((e) => { const r = e.getBoundingClientRect(); return !r.width || r.right <= l.left || r.left >= l.right || r.bottom <= l.top || r.top >= l.bottom; }); })()`), `${tag}: it covers none of the studio's buttons`);
await b.click(".s3d-leave");
check(await b.wait(`${world}.dataset.stage === "shut" && !document.querySelector("[data-door-inert]")`, 12000), `${tag}: the way out closes it`);
await sleep(500);
check(Math.abs((await b.ev("scrollY")) - y) < 4 && (await b.ev("location.href")) === url, `${tag}: back on the page, where the visitor was`);

// a kind of piece, and the browser's own Back
await b.ev(`${q(".s3d-types")}.scrollIntoView({ block: "center", behavior: "instant" }); true`); await sleep(300);
await b.click(".s3d-type:nth-child(2)");
check(await b.wait(`${world}.dataset.stage === "open" && /type=neon/.test(${inside}.location.search)`, 12000), `${tag}: a kind of piece opens on it`);
await shot("porte-neon");
await b.ev("history.back(); true");
check(await b.wait(`${world}.dataset.stage === "shut"`, 12000), `${tag}: Back closes it`);

// the language: one tap, on the page the visitor is on
await b.go(`${base}/${lang}/atelier`, { wait: 1500 });
const sw = `[...document.querySelectorAll(".site-header-end .lang a")].find((a) => a.lang === "${other}")`;
check(await b.ev(`(() => { const e = ${sw}, r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= innerWidth && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("a") === e; })()`), `${tag}: the other language is in the header`);
if (phone) check(await b.ev(`(() => { const w = ${q(".site-wordmark")}.getBoundingClientRect(), e = ${q(".site-header-end")}.getBoundingClientRect(); return w.right <= e.left && e.right <= innerWidth; })()`), `${tag}: the header holds it all`);
await shot("langue");
const at = await b.ev(`(() => { const r = ${sw}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
check(await b.wait(`location.pathname === "/${other}/atelier"`, 10000), `${tag}: one tap changes it, on the same page`);
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
b.close();
process.exit(done() ? 1 : 0);
