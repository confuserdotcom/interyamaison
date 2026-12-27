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
check(await b.wait(`${q(".ws")}.dataset.wood === "black" && ${q(".cp-stage")}.getBoundingClientRect().top < innerHeight`, 8000), `${tag}: the button takes the wood to the wall the visitor draws`);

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
// The detail must follow the selected photo, including after a finish or tone change.
for (const side of ["frame", "light"]) {
  const selector = `[data-look="${side}"] .fade`;
  await see(selector);
  const r = await b.ev(`${q(selector)}.getBoundingClientRect().toJSON()`);
  const lens = q(selector + " .mirror-lens");
  if (+W > 900) {
    await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.left + r.width * 0.34, y: r.top + r.height * 0.4 });
    check(await b.wait(`getComputedStyle(${lens}).opacity === "1" &&
      getComputedStyle(${lens}).backgroundImage.includes(${q(selector)}.dataset.showing) &&
      parseFloat(getComputedStyle(${lens}).backgroundSize) > ${r.width * 2}`), `${tag}: magnifies the current ${side} photo`);
    await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    check(await b.wait(`getComputedStyle(${lens}).opacity === "0"`), `${tag}: the lens fades away on exit`);
  } else {
    // A real mouse left over the photo by a previous pick can move on the next scroll frame.
    check(await b.ev(`(() => {
      const photo = ${q(selector)};
      photo.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
      photo.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      photo.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "touch" }));
      return !${lens}.hasAttribute("data-active") && getComputedStyle(photo).touchAction === "auto";
    })()`), `${tag}: touching the ${side} photo leaves scrolling alone`);
  }
}
check((await query("light")) === `/${lang}/configurateur capsule brass cool back`, `${tag}: the 3D link carries the light (${await query("light")})`);
check(await b.ev(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.looks-bar .cp-pick, .look-bar .cp-pick, .look-bar a')].every((e) => e.getBoundingClientRect().height >= 44)`), `${tag}: nothing widens the page, every choice is 44 px`);
check(await b.ev(`[...document.querySelectorAll('.fade img[data-at="top"]')].every((i) => i.alt.length > 10) && /d’ambiance|Ambiance pictures/.test(${q(".looks-note")}.textContent)`), `${tag}: each picture is described, and the page says they are ambiance pictures`);

await b.go(`${base}/${lang}/catalogue/bois`, { wait: 1800 });
await see(".looks-trio"); await sleep(1500);
check(await b.ev(`[...document.querySelectorAll('.looks-trio img')].filter((i) => i.complete && i.naturalWidth).length >= 2`), `${tag}: the woodwork page shows three more pieces`);
await shot("trio", ".looks-trio");
if (+W < 700) {
  check(await b.ev(`(() => {
    const strip = document.querySelector(".looks-trio");
    strip.focus();
    return strip.tabIndex === 0 && document.activeElement === strip && !!strip.getAttribute("aria-label");
  })()`), `${tag}: keyboard focus reaches the named woodwork gallery`);
  await b.key("ArrowRight");
  check(await b.wait('document.querySelector(".looks-trio").scrollLeft > 20'), `${tag}: arrow keys move the gallery`);
}
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
// the way into the 3D studio, and before/after, on the home page (CON-452)
await b.go(`${base}/${lang}`, { wait: 1800 });
check(await b.ev(`[...document.querySelectorAll(".s3d-type")].map((a) => new URL(a.href).searchParams.get("type")).join() === "mirror,neon,art,wallpaper,wood" && document.querySelectorAll("canvas").length === 0`), `${tag}: five buttons open the 3D studio, no 3D is loaded with the page`);
check(await b.ev(`document.querySelector(".home-wood-link a")?.pathname === "/${lang}/catalogue/bois"`), `${tag}: direct link to woodwork under the comparison`);
check(await b.ev('!!document.querySelector(".curtain[data-home-motion]")'), `${tag}: home owns the motion layer`);
const cut = `getComputedStyle(${q(".ba-reveal")}).clipPath`;
await b.ev(`${q(".ba-stage")}.scrollIntoView({ block: "center", behavior: "instant" }); true`);
check(await b.wait(`[...document.querySelectorAll(".ba-stage img")].every((i) => i.complete && i.naturalWidth > 0)`, 15000), `${tag}: before and after are both there`);
const half = await b.ev(cut);
await b.ev(`${q(".ba-stage input")}.focus({ preventScroll: true }); true`);
for (let i = 0; i < 20; i++) await b.key("ArrowRight");
check(await b.wait(`${cut} !== ${JSON.stringify(half)} && ${q(".ba-stage input")}.value === "70"`), `${tag}: the keyboard moves the handle (${half} to ${await b.ev(cut)})`);
const box = await b.ev(`(() => { const r = ${q(".ba-stage")}.getBoundingClientRect(); return { x: r.x + r.width * 0.2, y: r.y + r.height / 2 }; })()`);
for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...box, button: "left", clickCount: 1 });
check(await b.wait(`Math.abs(${q(".ba-stage input")}.value - 20) < 5`), `${tag}: a press on the picture moves it there`);
await shot("avant", ".ba-stage");

// the woodwork page: pieces and styles in pictures, each opening the wall on it
await b.go(`${base}/${lang}/catalogue/bois`, { wait: 1800 });
check(await b.ev(`document.querySelectorAll(".look-piece").length === 12 && document.querySelectorAll('input[name="look-style"]').length === 9`), `${tag}: twelve pieces and nine styles`);
await b.click('.look-piece:has(img[src*="piece-dressing"])');
check(await b.wait(`${q(".ws")}.dataset.work === "dressing" && ${q(".cp-stage")}.getBoundingClientRect().top < innerHeight`, 8000), `${tag}: a piece opens the wall on it`);
await b.ev('window.livingRoom = document.querySelector(".looks-style .ba-room > img"); true');
await b.click('input[name="look-style"][value="geo"]');
check(await b.wait(`${q(".looks-style")}.dataset.showing.includes("style-geo")`, 15000), `${tag}: a style fades in`);
check(await b.ev('livingRoom === document.querySelector(".looks-style .ba-room > img") && livingRoom.src.includes("salon-avant")'), `${tag}: one living room under every wall finish`);
check(await b.ev('!document.querySelector("[data-home-motion]") && !document.getAnimations().some(a => a.animationName?.startsWith("interya-"))'), `${tag}: homepage motion stays off the catalogue`);
const woodLight = (opacity) => b.wait(`(() => {
  const layers = document.querySelectorAll(".look-piece .evening-shade, .looks-trio .evening-shade, .looks-style .ba-evening");
  return layers.length === 16 && [...layers].every(e => getComputedStyle(e).opacity === "${opacity}");
})()`);
await b.ev('document.querySelector(".site-header .appearance").click(); true');
check(await b.ev(`document.querySelectorAll(".cat-tabs svg").length === 7 && !document.querySelector(".cat-tabs img")`), `${tag}: catalogue navigation uses line icons`);
check(await b.ev(`!document.querySelector(".cp-pick--tile .evening-shade")`), `${tag}: chooser photos retain their original lighting`);
check(await woodLight(1), `${tag}: evening covers all twelve pieces, three details and the style preview`);
await b.ev('document.querySelector(".site-header .appearance").click(); true');
check(await woodLight(0), `${tag}: woodwork returns to daylight`);
await sleep(800); await shot("style", ".looks-style");
await b.click(".looks-style + .looks-bar .btn");
check(await b.wait(`${q(".ws")}.dataset.panel === "geo"`, 8000), `${tag}: the style goes to the wall`);
const rooms = await b.ev(`[...document.querySelectorAll('input[name="ba-room"]')].map((i) => i.value)`);
check(rooms.length === 8, `${tag}: eight rooms, before and after (${rooms.join(", ")})`);
for (const room of rooms.slice(1)) {
  await b.click(`input[name="ba-room"][value="${room}"]`);
  check(await b.wait(`["before", "after"].every((side) => { const i = document.querySelector('.ba img[data-side="' + side + '"]'); return i.src.includes("${room}-" + (side === "before" ? "avant" : "apres")) && i.complete && i.naturalWidth > 0; })`, 10000), `${tag}: ${room}, both pictures drawn`);
  await sleep(300); await shot(`ba-${room}`, ".ba");
}
check(await b.ev(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('img')].every((i) => i.hasAttribute("alt"))`), `${tag}: nothing widens the woodwork page`);
b.close();
process.exit(done() ? 1 : 0);
