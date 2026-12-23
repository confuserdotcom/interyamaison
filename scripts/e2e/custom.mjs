// Browser test for "your own design": a real file picked into the import
// (SVG, DXF, and files that cannot be made), its preview with fixes and a
// pick between shapes (CON-70), no drawing pad (removed, CON-68),
// the link carrying the design, its width and rotation, the design coming back
// after another shape, and an old link with a hand-drawn shape still opening.
// Needs a running build, then:
//   node scripts/e2e/custom.mjs http://localhost:3112 1440 900 [shots-dir]
//   node scripts/e2e/custom.mjs http://localhost:3112 390 844 [shots-dir]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H;
const { check, done } = checker();
if (shots) mkdirSync(shots, { recursive: true });
const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const b = await open(w, h);

const query = () => b.ev(`Object.fromEntries(new URLSearchParams(location.search))`);
const canvasBox = () => b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');if(!c)return null;const r=c.getBoundingClientRect();const t=Math.max(0,r.top),bt=Math.min(innerHeight,r.bottom);return {x:Math.round(r.left),y:Math.round(t),w:Math.floor(r.width/2)*2,h:Math.floor((bt-t)/2)*2}})()`);
const note = () => b.ev(`document.querySelector('.custom-note')?.textContent ?? ''`);
const problem = () => b.ev(`!!document.querySelector('.custom-note.is-problem')`);

/** the view as grey pixels, to tell two pictures apart */
async function shot(name) {
  await sleep(400);
  let res;
  for (let i = 0; i < 4 && !res?.data; i++) { if (i) await sleep(800); res = await b.send("Page.captureScreenshot", { format: "png" }); }
  const at = await canvasBox();
  const png = Buffer.from(res.data, "base64");
  if (shots) writeFileSync(join(shots, `${name}-${w}.png`), png);
  return execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `crop=${at.w}:${at.h}:${at.x}:${at.y},scale=160:100`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: png });
}
const differ = (a, c) => a.reduce((t, v, i) => t + Math.abs(v - c[i]), 0) / a.length;

/** scrolls an element into the part of the screen the sticky view leaves free, and returns its middle */
async function aim(expr) {
  // the free part of the screen: under the view on a phone, all of it beside the panel on a desktop
  const ok = await b.ev(`(()=>{const e=${expr};if(!e)return false;
    // on a phone the panel is a sheet that scrolls inside itself: bring the control into it first,
    // below its sticky tab bar
    const sheet=e.closest('.studio-panel');if(sheet&&sheet.scrollHeight>sheet.clientHeight){const pr=sheet.getBoundingClientRect(),er=e.getBoundingClientRect();const tl=sheet.querySelector('[role=tablist]'),bar=tl?Math.min(120,Math.max(0,tl.getBoundingClientRect().bottom-pr.top)):0;sheet.scrollTop+=er.top-pr.top-Math.max(bar+8,(pr.height-er.height)/2);}
    const v=document.querySelector('.studio-view').getBoundingClientRect(), p=document.querySelector('.studio-panel').getBoundingClientRect();
    const top=v.right<=p.left+1?0:Math.max(0,v.bottom), free=innerHeight-top;
    const r=e.getBoundingClientRect();
    const want=r.height<free-20?top+(free-r.height)/2:top+10;
    scrollTo({top:scrollY+r.top-want,behavior:'instant'});return true})()`);
  if (!ok) return null;
  await sleep(450);
  return b.ev(`(()=>{const e=${expr};const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+Math.min(r.height/2,40);const hit=document.elementFromPoint(x,y);return {x,y,w:r.width,h:r.height,left:r.left,top:r.top,hit:!!hit&&(hit===e||e.contains(hit)||hit.contains(e))}})()`);
}
const mouse = (type, x, y, buttons = 1) => b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
async function click(expr) {
  const p = await aim(expr);
  if (!p || !p.hit) return false;
  await mouse("mousePressed", p.x, p.y); await mouse("mouseReleased", p.x, p.y, 0);
  await sleep(600);
  return true;
}
const chip = (text) => `[...document.querySelectorAll('.studio-panel .chip')].find(c=>c.textContent.trim()===${JSON.stringify(text)})`;
const button = (text) => `[...document.querySelectorAll('.studio-panel button')].find(c=>c.textContent.trim()===${JSON.stringify(text)})`;

/** picks a file into the import, as the file dialog would */
async function pick(name) {
  const { root } = await b.send("DOM.getDocument", { depth: -1, pierce: true });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: ".custom-file input[type=file]" });
  if (!nodeId) return false;
  await b.send("DOM.setFileInputFiles", { nodeId, files: [join(fixtures, name)] });
  await sleep(1200);
  return true;
}

await b.go(`${base}/fr/configurateur?w=80&h=160&fresh=1`);
for (let i = 0; i < 40 && !(await canvasBox()); i++) await sleep(250);
await sleep(2500);
const before = await shot("custom-before");

// the shape list offers the visitor's own design
check(await click(chip("Votre dessin")), "the 'Votre dessin' chip can be clicked");
check(await b.ev(`!!document.querySelector('.custom-file input[type=file]')`), "the import shows");
check(!(await b.ev(`!!document.querySelector('.draw-canvas') || [...document.querySelectorAll('.studio-panel button')].some(c=>/Dessiner/.test(c.textContent))`)), "there is no drawing pad any more (CON-68)");
check((await query()).s !== "custom", "picking it alone does not change the mirror yet");

const preview = () => b.ev(`(()=>{const p=document.querySelector('.custom-preview');return p?{kept:!!p.querySelector('.custom-kept'),read:!!p.querySelector('.custom-read'),marks:p.querySelectorAll('.custom-smoothed').length,fixes:[...p.querySelectorAll('.custom-fixes li')].map(l=>l.textContent),choices:[...p.querySelectorAll('.chip')].map(c=>c.textContent.trim())}:null})()`);
const takeShape = () => click(button("Utiliser cette forme"));

// a heart, as an SVG file: first a preview, the mirror changes only on "use" (CON-70)
check(await pick("heart.svg"), "an SVG file can be picked");
let pv = await preview();
check(pv?.kept && pv?.read, `a preview shows the outline read and the shape kept (${JSON.stringify(pv)})`);
check((await query()).s !== "custom", "the preview alone does not change the mirror");
check(await takeShape(), "'Utiliser cette forme' can be clicked");
check(!(await preview()), "the preview closes once the shape is used");
let q = await query();
check(q.s === "custom" && /^[A-Za-z0-9_-]{8,256}$/.test(q.p ?? ""), `the design goes in the link (s=${q.s}, p is ${(q.p ?? "").length} characters)`);
check(/Votre forme est prête : 80 × 72 cm/.test(await note()), `it says the shape is ready, with its size (${await note()})`);
const heart = await shot("custom-heart");
check(differ(before, heart) > 2, `the mirror on screen takes the design (differs by ${differ(before, heart).toFixed(1)})`);
const heartP = q.p;

// the files that cannot be made each say why, and leave the mirror as it was
for (const [file, says] of [
  ["open.svg", "n’est pas fermé"],
  ["crossing.svg", "se croise lui-même"],
  ["notes.txt", "ni un SVG ni un DXF"],
]) {
  await pick(file);
  const text = await note();
  check((await problem()) && text.includes(says), `${file}: "${text}"`);
  check((await query()).p === heartP, `${file}: the mirror keeps the last good design`);
}

// a broken file: a small gap closed, a speck ignored, a slit too narrow for the bit filled and marked
await pick("broken.svg");
pv = await preview();
check(!(await problem()) && pv?.fixes.length === 3, `the broken file is put right, and says how (${JSON.stringify(pv?.fixes)})`);
check(pv?.fixes.some((f) => /écart/.test(f)) && pv?.fixes.some((f) => /point isolé/.test(f)) && pv?.fixes.some((f) => /adouci/.test(f)), "a gap, a speck and a tight inside curve");
check(pv?.marks === 1, `the smoothed place is marked on the preview (${pv?.marks})`);
await shot("custom-broken");
check((await query()).p === heartP, "the mirror keeps the heart until the fixed shape is used");

// two separate shapes: the client picks one
await pick("pieces.svg");
pv = await preview();
check(pv?.choices.join("|") === "Forme 1|Forme 2", `a file with two shapes offers both (${pv?.choices})`);
check(await click(chip("Forme 2")), "the second shape can be picked");
await takeShape();
q = await query();
check(q.s === "custom" && q.p !== heartP && Math.abs(+q.h / +q.w - 1) < 0.03, `the circle is used, round (${q.w} x ${q.h} cm)`);

// a DXF: an arch drawn as three lines and an arc
await pick("arch.dxf");
await takeShape();
q = await query();
check(q.s === "custom" && q.p !== heartP && !(await problem()), `a DXF made of lines and an arc is taken (${await note()})`);
check(Math.abs(+q.h / +q.w - 1.5) < 0.03, `it keeps its proportions, 600 x 900 (${q.w} x ${q.h} cm)`);

// the width slider: the height follows
const slider = `[...document.querySelectorAll('.studio-panel .slider')].find(l=>l.textContent.startsWith('Largeur'))?.querySelector('input')`;
const w0 = +q.w;
const at = await aim(slider);
check(!!at?.hit, "the width slider is in view");
await mouse("mousePressed", at.x, at.y); await mouse("mouseReleased", at.x, at.y, 0);
for (let i = 0; i < 5; i++) await b.key("ArrowRight");
// the link follows a moment later, longer on a busy runner (CON-281)
await b.wait(`new URLSearchParams(location.search).get('w') === '${w0 + 5}'`, 10000);
q = await query();
check(+q.w === w0 + 5 && Math.abs(+q.h / +q.w - 1.5) < 0.03, `arrow keys widen it and the height follows (${w0} to ${q.w} x ${q.h})`);

// a quarter turn
const [tw, th] = [q.w, q.h];
check(await click(button("Échanger largeur et hauteur")), "the turn button can be clicked");
await b.wait(`new URLSearchParams(location.search).get('w') === '${th}'`, 10000);
q = await query();
check(q.w === th && Math.abs(+q.h - +tw) <= 1, `a quarter turn swaps width and height (${tw} x ${th} to ${q.w} x ${q.h})`);

// the design the rest of the test works with: the DXF arch, widened and turned
const designP = q.p;

// another shape, then the design again
await click(chip("Arche"));
// the link follows the chip a moment later: on the runner it was read one step behind (CON-281)
await b.wait(`new URLSearchParams(location.search).get('s') === 'arch'`, 10000);
q = await query();
check(q.s === "arch" && !("p" in q), "another shape drops the design from the link");
await click(chip("Votre dessin"));
q = await query();
check(q.s === "custom" && q.p === designP, "picking 'Votre dessin' again brings the same design back");

// the link opens the same design for someone else
const link = await b.ev("location.search");
await b.go(`${base}/fr/configurateur${link}`);
for (let i = 0; i < 40 && !(await canvasBox()); i++) await sleep(250);
await sleep(2500);
q = await query();
check(q.s === "custom" && q.p === designP, "the shared link opens on the same design");

// a link made before CON-68 with a shape drawn by hand still opens on that shape
const OLD = "__9c_icAYP5NAGr-cAB6_poAl_6-ALr-1QDX_vQANP8OAZT_GQHE_ywBJQAsATEAJQFiABgBngAHAc0A8wD6ANkAJAHCAEIBsQBUAZUAbQF2AIMBUwCUAS4AnwEGAKQB6_-jAcT_mwGf_44Bfv96AVf_WgE2_zYBGf8NAQL_4QDw_rMA4_6EANr-UwDU_hYA1P7k_9j-s__h_oL_7_5T_wD_Jf8W__n-Mv_P_lv_of55_4n-pf9w_sr_Y_7k_17-";
await b.go(`${base}/fr/configurateur?s=custom&w=60&h=84&p=${OLD}`);
for (let i = 0; i < 40 && !(await canvasBox()); i++) await sleep(250);
await sleep(1500);
q = await query();
check(q.s === "custom" && q.p === OLD, "an old link with a hand-drawn shape still opens on it");
await b.go(`${base}/fr/configurateur${link}`);
for (let i = 0; i < 40 && !(await canvasBox()); i++) await sleep(250);
await sleep(2500);

// the close-up works on a design too
check(await click(`[...document.querySelectorAll('details.group > summary')].find(s=>s.textContent.includes('Cadre et verre'))`), "the frame group opens on a design");
await sleep(2200);
const closeShot = await shot("custom-closeup");
check(closeShot.length > 0, "the close-up draws");

check(b.errors.length === 0, `no errors in the console${b.errors.length ? ` (${b.errors[0]})` : ""}`);
b.close();
process.exit(done() ? 1 : 0);
