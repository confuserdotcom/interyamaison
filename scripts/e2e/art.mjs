// A framed picture in the studio (CON-457): the client's own picture on the wall, cropped, sized and framed.
// - "Tableau" offers the atelier's canvases and a button for one's own picture; every option is a drop-down
//   that says what is chosen, and one closes when another opens
// - a picture chosen shows on the wall, the piece takes its shape, the design keeps it
// - it is dragged inside its frame, zoomed, framed wide with a mat; the address and the summary say so
// - a file that is no picture says so and changes nothing; going back to a canvas forgets the picture
// - reloading brings the same piece back; it goes to the cart with its crop and its frame
// Needs Google Chrome and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/art.mjs http://localhost:3112 1440 900
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "1440", H = "900"] = process.argv.slice(2);
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const { check, done } = checker();
const b = await open(+W, +H);
const tag = `${W}px`;
const param = (k) => b.ev(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
const till = async (k, ok) => { for (let i = 0; i < 40; i++) { if (ok(await param(k))) return true; await sleep(150); } return false; };
const value = (id) => b.ev(`document.querySelector('[data-fold=${id}] .fold-v')?.textContent.trim()`);
const openFold = async (id) => { if (!(await b.ev(`document.querySelector('[data-fold=${id}]').open`))) await b.click(`[data-fold=${id}] > summary`); await b.rest(`document.querySelector('[data-fold=${id}]')`); };
const choose = async (file) => {
  const { root: doc } = await b.send("DOM.getDocument", { depth: -1, pierce: true });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: doc.nodeId, selector: "[data-own-picture]" });
  await b.send("DOM.setFileInputFiles", { nodeId, files: [join(root, file)] });
};

try {
  await b.go(`${base}/fr/configurateur?type=art`);
  await b.still();
  await b.ready("[data-fold=size] > summary");
  check((await b.ev(`document.querySelectorAll('input[name=art]').length`)) === 5, `${tag}: five canvases of the atelier to pick from`);
  check((await value("picture")) === "Pivoine" && (await value("size")) === "60 × 80 cm" && (await value("frame")) === "Doré", `${tag}: each drop-down says what is chosen`);
  await openFold("size");
  check(await b.ev(`document.querySelectorAll('.tab-panel:not([hidden]) details.fold[open]').length === 1`), `${tag}: opening one drop-down closes the other`);

  // the one just opened is in sight: on a phone right under the steps, never behind them (CON-457)
  for (const id of ["size", "frame", "edge", "size"]) {
    await openFold(id);
    const at = await b.ev(`(() => { const s = document.querySelector('[data-fold=${id}] > summary').getBoundingClientRect(), t = document.querySelector('.studio-panel .tab-list').getBoundingClientRect(); return { title: Math.round(s.top), end: Math.round(s.bottom), steps: Math.round(t.bottom), seen: document.querySelector('[data-fold=${id}]').contains(document.elementFromPoint(s.x + 30, s.y + s.height / 2)) }; })()`);
    check(at.seen && (+W < 700 ? Math.abs(at.title - at.steps) <= 4 : at.end <= +H), `${tag}: "${id}" opened is in sight (${JSON.stringify(at)})`);
  }

  await openFold("picture");
  await choose("package.json");
  check(await b.wait(`/ne s’ouvre pas/.test(document.querySelector('[data-fold=picture] [role=status]').textContent)`, 8000), `${tag}: a file that is no picture says so`);
  check((await value("picture")) === "Pivoine", `${tag}: and changes nothing`);

  await choose("public/photos/tableau-arbre.jpg");
  check(await till("img", (v) => !!v), `${tag}: the client's picture is in the design (${(await param("img"))?.slice(0, 20)})`);
  check((await value("picture")) === "Votre image", `${tag}: the drop-down says it is theirs`);
  const [w0, h0] = [+(await param("w")), +(await param("h"))];
  check(Math.abs(w0 / h0 - 0.75) < 0.07, `${tag}: the piece takes the picture's shape (${w0} × ${h0})`);

  await openFold("size");
  await b.ev(`[...document.querySelectorAll('input[name=format]')].find((i) => i.parentElement.textContent.includes('60 × 60')).click()`);
  check(await till("h", (v) => v === "60"), `${tag}: a common size in one tap`);

  await openFold("crop");
  // the picture's own shape is measured once it has loaded: until then it fits its frame exactly, with nothing to drag
  check(await b.wait(`(()=>{const i=document.querySelector('.cropper img');return !!i&&i.complete&&parseFloat(i.style.height)>101})()`, 15000), `${tag}: the picture is taller than its square frame, so it can be moved`);
  await b.rest(`document.querySelector('.cropper')`);
  const r = await b.ev(`(()=>{const r=document.querySelector('.cropper').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+40}})()`);
  for (const [type, dy] of [["mousePressed", 0], ["mouseMoved", 10], ["mouseMoved", 24], ["mouseReleased", 24]]) { await b.send("Input.dispatchMouseEvent", { type, x: r.x, y: r.y + dy, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }); await sleep(80); }
  check(await till("crop", (v) => /^100\.50\.\d+$/.test(v ?? "") && +v.split(".")[2] < 50), `${tag}: dragging the picture down shows more of its top (${await param("crop")})`);
  await b.ev(`document.querySelector('.cropper').focus()`);
  await b.key("ArrowDown");
  check((await value("crop")) === "Ajusté", `${tag}: the arrows move it too, and the drop-down says it is adjusted`);

  await openFold("frame");
  await b.ev(`[...document.querySelectorAll('input[name=aframe]')].find((i) => i.parentElement.textContent.trim() === 'Noyer').click()`);
  await openFold("edge");
  await b.ev(`[...document.querySelectorAll('input[name=aedge]')].find((i) => i.parentElement.textContent.trim() === 'Large').click()`);
  await b.ev(`document.querySelector('[data-fold=edge] input[type=checkbox]').click()`);
  check(await till("mat", (v) => v === "1") && (await param("frame")) === "walnut" && (await param("edge")) === "wide", `${tag}: a wide walnut frame with a mat`);
  const rows = await b.ev(`[...document.querySelectorAll('.sheet-rows dd')].map((d) => d.textContent).join(' | ')`);
  check(/Votre image/.test(rows) && /Noyer, large, passe-partout blanc/.test(rows) && /zoom 100 %/.test(rows), `${tag}: the summary tells the atelier all of it (${rows})`);
  check(await b.ev(`document.documentElement.scrollWidth <= innerWidth`), `${tag}: nothing past the screen`);
  await b.still();

  const link = await b.url(), price = await b.ev(`document.querySelector('[data-price]').dataset.price`);
  await b.go(base + link);
  await b.still();
  check((await b.url()) === link && (await b.ev(`document.querySelector('[data-price]').dataset.price`)) === price, `${tag}: reloading brings the same piece and price back`);
  await b.click(".studio-actions .btn--secondary");
  check(await b.wait(`/edge=wide&mat=1&crop=/.test(JSON.stringify(localStorage))`, 5000), `${tag}: the cart keeps the frame, the mat and the crop`);

  await b.ev(`[...document.querySelectorAll('input[name=art]')].find((i) => i.parentElement.textContent.trim() === 'Arbre').click()`);
  check(await till("img", (v) => v === null) && (await param("crop")) === null && (await param("art")) === "tree", `${tag}: back to a canvas of the atelier, the picture and its crop are gone`);
  // every kind's options stay inside their column, on this screen and on a small laptop's: long words wrap, nothing is cut
  for (const width of [+W, +W > 1000 ? 1180 : 320]) {
    await b.send("Emulation.setDeviceMetricsOverride", { width, height: +H, deviceScaleFactor: 1, mobile: +W < 700 });
    for (const q of ["type=wallpaper", "type=wood", "type=art", "type=neon", "r=living", "type=wood&made=entree.entree.slats.veneer.walnut.standard.groove..top_under.1&w=150&h=240"]) {
      await b.go(`${base}/fr/configurateur?${q}`);
      await b.wait(`!!document.querySelector('.studio-panel .fold')`, 20000);
      await sleep(500);
      const cut = await b.ev(`(() => { const p = document.querySelector('.studio-panel'), end = Math.min(p.getBoundingClientRect().right, innerWidth) + 1; return [...p.querySelectorAll('button, summary, label, input, .price')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().right > end).map((e) => e.textContent.trim().slice(0, 24)).slice(0, 3); })()`);
      check(cut.length === 0, `${tag}: at ${width}px nothing is cut off beside "${q.slice(0, 16)}"${cut.length ? ` (${cut.join(" | ")})` : ""}`);
    }
  }
  check(b.errors.length === 0, `${tag}: no errors in the console${b.errors.length ? ` (${b.errors.slice(0, 2).join(" | ")})` : ""}`);
} finally { b.close(); }
process.exit(done() ? 1 : 0);
