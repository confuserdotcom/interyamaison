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
// the phone's line is one the browser calls 3G, as many ordinary ones are: the film and the real furniture still come
if (phone) await b.init(`Object.defineProperty(Navigator.prototype, "connection", { configurable: true, get: () => ({ effectiveType: "3g", saveData: false, downlink: 1.4, addEventListener() {}, removeEventListener() {} }) })`);
const shot = async (n) => process.env.SHOTS_DIR && b.shot(join(process.env.SHOTS_DIR, `${W}-${n}.png`));

await b.go(`${base}/${lang}`, { wait: 2500 });
check(await b.ev(`!${frame} && document.querySelectorAll("canvas").length === 0`), `${tag}: the first screen loads no 3D`);
check(await b.ev(`document.documentElement.scrollWidth <= innerWidth`), `${tag}: nothing widens the page`);

// on the page, a film of the room: the visitor scrolls past it and no 3D ever starts
await b.ev(`window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) __long.push(Math.round(e.duration)); }).observe({ type: "longtask" }); true`);
await b.ev(`(async () => { const h = document.documentElement.scrollHeight - innerHeight; for (let y = 0; y < h; y += 40) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => requestAnimationFrame(r)); } return true; })()`);
check(await b.ev(`!${frame} && document.querySelectorAll("canvas").length === 0`), `${tag}: scrolling the whole page starts no 3D (longest task ${await b.ev("Math.max(0, ...__long)")} ms)`);
await b.ev(`${q(".s3d-holder")}.scrollIntoView({ block: "center", behavior: "instant" }); true`);
const film = q(".s3d-film video");
check(await b.wait(`${film}.currentTime > 0.5 && !${film}.paused`, 20000), `${tag}: the film of the room plays`);
await shot("porte-film");
await b.ev(`scrollTo({ top: 0, behavior: "instant" }); true`);
check(await b.wait(`${film}.paused`, 5000), `${tag}: off screen it rests`);

// the way in
await b.ev(`${q(".s3d-holder")}.scrollIntoView({ block: "center", behavior: "instant" }); true`); await sleep(600);
const y = await b.ev("scrollY"), url = await b.ev("location.href");
await b.click(".s3d-enter");
const tapped = Date.now();
await sleep(350); await shot("porte-entree");
check(await b.wait(`${world}.dataset.stage === "open"`, 12000), `${tag}: a tap goes in`);
await shot("porte-attente");
check(await b.wait(`${world}.dataset.live === "true"`, 90000), `${tag}: the live room takes the film's place`);
// the furniture stands in the room before the visitor sees it; only a room still bare 12 s on shows as it is
const furnished = `${inside}.__studioDrawn?.set === true && ${inside}.performance.getEntriesByType("resource").some((r) => /living-riad.*\\.glb/.test(r.name))`;
const took = Date.now() - tapped, atOnce = await b.ev(furnished);
check(atOnce || (took > 12000 && (await b.wait(furnished, 60000))), `${tag}: with its real furniture, not plain shapes (${atOnce ? "there" : "not there"} when the room showed, after ${(took / 1000).toFixed(1)} s)`);
check(await b.ev(`localStorage.getItem("interya.design.last") === null`), `${tag}: until then it keeps no design`);
check(await b.wait(`${insideDoc}.documentElement.dataset.door === "open"`, 5000), `${tag}: and the studio opens`);
await b.ev(`${inside}.__same = 1; true`);
await sleep(2200); await shot("porte-ouverte");
check(await b.wait(`(() => { const r = ${world}.getBoundingClientRect(), c = ${insideDoc}.querySelector("canvas").getBoundingClientRect(); return r.left === 0 && r.top === 0 && Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2 && c.width > innerWidth * 0.6; })()`, 10000), `${tag}: it fills the screen (${await b.ev(`(() => { const r = ${world}.getBoundingClientRect(), c = ${insideDoc}.querySelector("canvas")?.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)].join(" × ") + " of " + innerWidth + " × " + innerHeight + ", the view " + Math.round(c?.width ?? 0); })()`)})`);
check(await b.wait(`${insideDoc}.documentElement.dataset.door === "open" && ${insideDoc}.querySelector(".studio-panel").getBoundingClientRect().width > 300 && ${insideDoc}.documentElement.scrollWidth <= innerWidth && ${insideDoc}.querySelector(".studio-panel").checkVisibility({ visibilityProperty: true })`, 10000), `${tag}: the choices are there`);
check(await b.ev(`document.activeElement === ${q(".s3d-leave")} && ${q(".s3d-leave")}.getBoundingClientRect().height >= 44 && !!${q(".wood")}.closest("[data-door-inert]")`), `${tag}: the way out has the focus, the page behind is out of reach`);
check(await b.ev(`(() => { const l = ${q(".s3d-leave")}.getBoundingClientRect(); return [...${insideDoc}.querySelectorAll(".studio-view button, .studio-view a, .studio-view select")].filter((e) => e.checkVisibility({ visibilityProperty: true })).every((e) => { const r = e.getBoundingClientRect(); return !r.width || r.right <= l.left || r.left >= l.right || r.bottom <= l.top || r.top >= l.bottom; }); })()`), `${tag}: it covers none of the studio's buttons`);
// Change the piece before closing. The whole iframe and its camera must survive.
const picked = await b.ev(`(() => { const e = ${insideDoc}.querySelector("input[name=shape]:not(:checked)"); e.click(); return e.value; })()`);
const shape = `${insideDoc}.querySelector("input[name=shape]:checked")?.value`;
check(!!picked && await b.wait(`${shape} === ${JSON.stringify(picked)}`), `${tag}: changes the mirror`);
await sleep(800);
await shot("edited");
await b.ev("window.__long = []");
await b.click(".s3d-leave");
check(await b.wait(`${world}.dataset.stage === "shut" && !document.querySelector("[data-door-inert]")`, 12000), `${tag}: the way out closes it`);
await sleep(500);
check(Math.abs((await b.ev("scrollY")) - y) < 4 && (await b.ev("location.href")) === url, `${tag}: back on the page, where the visitor was`);

const parked = `${world}.dataset.stage === "shut" && ${insideDoc}.documentElement.dataset.door === "parked"`;
check(await b.ev(`${parked} && ${film}.paused && ${world}.dataset.live === "true" && ${frame}.inert && document.activeElement.matches(".s3d-enter")`), `${tag}: edited preview, film paused, focus restored`);
console.log("Close long tasks", await b.ev("window.__long"));
await shot("parked");
// A slow renderer may still be finishing the edit. Require a settled
// frame in the studio's own clock before testing for continued inactivity.
check(await b.wait(`${parked} && ${inside}.__studioDrawn.last > 0 && ${inside}.performance.now() - ${inside}.__studioDrawn.last >= 750`, 15000), `${tag}: edited room settles after closing`);
const last = await b.ev(`${inside}.__studioDrawn.last`);
await sleep(750);
check(await b.ev(`${inside}.__studioDrawn.last === ${last}`), `${tag}: resting scene draws no more frames`);
await b.click(".s3d-enter");
check(await b.wait(`${insideDoc}.documentElement.dataset.door === "open" && ${inside}.__same === 1 && ${shape} === ${JSON.stringify(picked)}`), `${tag}: same piece resumes without replaying the film`);
await b.click(".s3d-leave");
check(await b.wait(parked), `${tag}: second close returns to the same preview`);

// a kind of piece, and the browser's own Back
await b.ev(`${q(".s3d-types")}.scrollIntoView({ block: "center", behavior: "instant" }); true`); await sleep(300);
await b.click(".s3d-type:nth-child(2)");
check(await b.wait(`${world}.dataset.live === "true" && ${inside}.__same === 1 && /type=neon/.test(${inside}.location.search)`, 12000), `${tag}: a kind of piece opens on it, the studio kept from before`);
await shot("porte-neon");
await b.ev("history.back(); true");
// the room may still be loading its furniture: 7 s seen with the processor slowed 20 times
check(await b.wait(`${world}.dataset.stage === "shut"`, 30000), `${tag}: Back closes it`);

await b.click(".s3d-enter");
check(await b.wait(`${insideDoc}.documentElement.dataset.door === "open" && /type=neon/.test(${inside}.location.search)`), `${tag}: main card resumes neon, not a new mirror`);
await b.click(".s3d-leave");
check(await b.wait(parked), `${tag}: neon returns to the card`);

// the language: one tap, on the page the visitor is on
await b.go(`${base}/${lang}/atelier`, { wait: 1500 });
const sw = `[...document.querySelectorAll(".site-header-end .lang a")].find((a) => a.lang === "${other}")`;
check(await b.wait(`(() => { const e = ${sw}, r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= innerWidth && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("a") === e; })()`, 10000), `${tag}: the other language is in the header`);
if (phone) check(await b.ev(`(() => { const w = ${q(".site-wordmark")}.getBoundingClientRect(), e = ${q(".site-header-end")}.getBoundingClientRect(); return w.right <= e.left && e.right <= innerWidth; })()`), `${tag}: the header holds it all`);
await shot("langue");
const at = await b.ev(`(() => { const r = ${sw}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
check(await b.wait(`location.pathname === "/${other}/atelier"`, 10000), `${tag}: one tap changes it, on the same page`);
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
b.close();
process.exit(done() ? 1 : 0);
