// Browser test for "Me in front of it" in the 3D configurator. Needs Google
// Chrome, ffmpeg and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/people.mjs http://localhost:3112 1440 900 [shots-dir] [reduce]
//   node scripts/e2e/people.mjs http://localhost:3112 390 844 [shots-dir]
// Acts like a visitor, with the mouse and the keyboard: opens the panel,
// changes heights, adds and removes people, looks through their eyes and
// comes back, and reads the sentence each time.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots, reduceArg] = process.argv.slice(2);
const w = +W, h = +H;
const reduce = reduceArg === "reduce";
const { check, done } = checker();
const b = await open(w, h, { reduce });
if (shots) mkdirSync(shots, { recursive: true });
const tag = `${w}${reduce ? "-reduce" : ""}`;

const canvas = `document.querySelector('.studio-view canvas')`;
const onScreen = () => b.ev(`(()=>{const c=${canvas};if(!c)return null;const r=c.getBoundingClientRect();const t=Math.max(0,r.top),bt=Math.min(innerHeight,r.bottom);return {x:Math.round(r.left),y:Math.round(t),w:Math.floor(r.width/2)*2,h:Math.floor((bt-t)/2)*2}})()`);
async function shot(name) {
  await sleep(300);
  let res;
  for (let i = 0; i < 4 && !res?.data; i++) {
    if (i) await sleep(800);
    res = await b.send("Page.captureScreenshot", { format: "png" });
  }
  const at = await onScreen();
  if (!res?.data || !at || at.h < 100) throw new Error(`could not capture ${name}: ${JSON.stringify(at)}`);
  const png = Buffer.from(res.data, "base64");
  if (shots) writeFileSync(join(shots, `people-${name}-${tag}.png`), png);
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `crop=${at.w}:${at.h}:${at.x}:${at.y},scale=160:100`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: png });
  return { raw };
}
const differ = (a, c) => a.raw.reduce((t, v, i) => t + Math.abs(v - c.raw[i]), 0) / a.raw.length;

async function press(at) {
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
}
/** clicks, with the mouse, the element an expression finds, once scrolled into view, only if nothing covers it */
async function clickEl(expr, scroll = true) {
  if (scroll) {
    await b.ev(`(()=>{const el=${expr};if(el)el.scrollIntoView({block:'end'})})()`);
    await sleep(900);
  }
  // the scroll is smooth: on the CI runner, busy drawing the 3D in software, it was still under way after
  // 0.9 s, the button was not under the pointer yet and every check after "a person can be added" failed
  // (CON-281). Look again for up to 10 s, as several.mjs does.
  const look = `(()=>{const el=${expr};if(!el)return null;const r=el.getBoundingClientRect();const x=r.left+Math.min(r.width/2,60),y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return hit&&el.contains(hit)?{x,y}:null})()`;
  let at = await b.ev(look);
  for (let t = 0; !at && t < 20; t++) { await sleep(500); at = await b.ev(look); }
  if (!at) return false;
  await press(at);
  return true;
}
const key = async (k, code) => {
  for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowRight: 39 }[k] });
};

// the panel's tabs: the people live under tab 4, "Vue"; the finishes under tab 1, "Pièce"
const tab = (id) => `document.getElementById('tab-${id}')`;
const summary = (t) => `[...document.querySelectorAll('details.group > summary')].find(s=>s.textContent.includes(${JSON.stringify(t)}))`;
const chipIn = (scope, t) => `[...document.querySelectorAll(${JSON.stringify(scope)})].flatMap(e=>[...e.querySelectorAll('.chip')]).find(c=>c.textContent.trim()===${JSON.stringify(t)})`;
const people = `[...document.querySelectorAll('fieldset.person')]`;
const lines = () => b.ev(`${people}.map(f=>f.querySelector('.person-seen').textContent)`);
const checked = (expr) => b.ev(`(()=>{const c=${expr};return !!c&&c.querySelector('input').checked})()`);
const backBtn = `document.querySelector('.studio-back')`;

await b.go(`${base}/fr/configurateur?r=living&s=arch&w=80&h=160&f=brass&y=100&fresh=1`);
for (let i = 0; i < 40 && !(await b.ev(`!!${canvas}`)); i++) await sleep(250);
await sleep(2500);

check(!(await b.ev(`[...document.querySelectorAll('.studio-quick .chip')].some(c=>c.textContent.includes('Silhouette'))`)), "the old 1.70 m figure toggle is gone from the quick bar");
const empty = await shot("room");

// opening the panel shows the person and their sentence
check(await clickEl(tab("view")), "the 'Vue' tab opens with the mouse");
await sleep(1500);
const one = await lines();
check(one.length === 1, `one person to start with (${one.length})`);
// 1.65 m, eye 1.544 m, arch from 100 to 260 cm: from 2 × 1.00 − 1.544 = 0.456 m, below the hips (0.87 m), above the knees (0.47 m)
check(one[0] === "À 1,65 m, vous vous voyez de la tête aux genoux.", `the adult's sentence reads right: "${one[0]}"`);
check(await checked(chipIn("fieldset.people", "Les voir dans la pièce")), "opening the panel shows the people in the room");
const withPerson = await shot("person");
check(differ(empty, withPerson) > 1, `the person appears in the room (${differ(empty, withPerson).toFixed(2)})`);

// the child preset, with the mouse
check(await clickEl(chipIn("fieldset.person", "Enfant · 120")), "the child preset can be clicked");
await sleep(400);
const child = (await lines())[0];
check(child.startsWith("À 1,20 m") && child !== one[0], `the sentence follows the child's height: "${child}"`);
check(await checked(chipIn("fieldset.person", "Enfant · 120")), "the child preset shows as picked");

// the height slider, with the keyboard: two steps right
await b.ev(`${people}[0].querySelector('input[type=range]').focus()`);
await key("ArrowRight", "ArrowRight"); await key("ArrowRight", "ArrowRight");
await sleep(300);
const slid = (await lines())[0];
check(slid.startsWith("À 1,22 m"), `arrow keys move the height a centimetre at a time: "${slid}"`);
check(!(await checked(chipIn("fieldset.person", "Enfant · 120"))), "the preset lets go once the height moves off it");

// a second person, and they take the place in front
check(await clickEl(`[...document.querySelectorAll('.studio-panel .text-btn')].find(x=>x.textContent==='Ajouter une personne')`), "a person can be added");
await sleep(400);
check((await lines()).length === 2, "two people now, each with a sentence");
const second = `${people}[1]`;
check(await clickEl(`[...${second}.querySelectorAll('.chip')].find(c=>c.textContent.trim()==='Adulte · 165')`), "the second person's adult preset can be clicked");
check(await clickEl(`[...${second}.querySelectorAll('.chip')].find(c=>c.textContent.trim()==='Devant le miroir')`), "the second person can be put in front of the mirror");
await sleep(600);
check(await b.ev(`${second}.querySelector('input[name=front]').checked`), "the second person is the one in front");

// through their eyes: the camera leaves the room view, and comes back
const before = await shot("two-people");
check(await clickEl(chipIn("fieldset.people", "Voir avec ses yeux")), "the eye view toggle can be clicked");
// until the camera has arrived, however slowly this machine draws (a fixed 1.6 s was too short on CI, CON-281)
await b.still({ max: 60000 });
const eyes = await shot("eye-view");
check(differ(before, eyes) > 12, `the view moves to the person's eyes (picture changes by ${differ(before, eyes).toFixed(1)})`);
check(await b.ev(`!!${backBtn}`), "the back button shows in the eye view");
// the sentence for whoever is in front matches what they see: change their height and the view follows
await b.ev(`${second}.querySelector('input[type=range]').focus()`);
for (let i = 0; i < 20; i++) await key("ArrowLeft", "ArrowLeft");
await b.still({ max: 60000 });
const lower = await shot("eye-view-lower");
check(differ(eyes, lower) > 2, `a shorter person sees from lower down (${differ(eyes, lower).toFixed(1)})`);
check(await clickEl(backBtn, false), "the back button can be clicked");
await b.still({ max: 60000 });
// a frame takes about 2 s to draw on the runner, so "nothing drawn for half a second" can come mid-flight
// (run 10: 22.0 from before). Shots until the view is back, for up to 30 s: a camera that never comes
// back still fails.
let home = await shot("eye-home");
for (const t0 = Date.now(); differ(before, home) >= differ(before, eyes) / 3 && Date.now() - t0 < 30000;) {
  await sleep(1000);
  home = await shot("eye-home");
}
check(differ(before, home) < differ(before, eyes) / 3, `back to the room view (${differ(before, home).toFixed(1)} from before)`);
check(!(await checked(chipIn("fieldset.people", "Voir avec ses yeux"))), "the eye view toggle is off again");

// the eye view and the finish close-up never fight over the camera
await clickEl(chipIn("fieldset.people", "Voir avec ses yeux"));
await sleep(reduce ? 400 : 1600);
await clickEl(tab("piece"));
await sleep(400);
check(await clickEl(summary("Cadre et verre")), "the frame group opens while looking through the eyes");
await sleep(reduce ? 400 : 1600);
await clickEl(backBtn, false);
await sleep(reduce ? 400 : 1600);
await clickEl(tab("view"));
await sleep(400);
check(!(await checked(chipIn("fieldset.people", "Voir avec ses yeux"))), "opening the close-up turns the eye view off");

// removing a person: the frame group opened above, so wait for the panel to settle
// and make sure the people group is still open before reaching for its button
if (!(await b.ev(`!!document.querySelector('fieldset.people')`))) await clickEl(tab("view"));
await sleep(reduce ? 300 : 800);
check(await clickEl(`[...${second}.querySelectorAll('.text-btn')].find(x=>x.textContent==='Retirer')`), "a person can be removed");
await sleep(400);
check((await lines()).length === 1, "one person left");
check(!(await b.ev(`!!document.querySelector('input[name=front]')`)), "with one person, no 'in front' choice is offered");

// a third person is the most
await clickEl(`[...document.querySelectorAll('.studio-panel .text-btn')].find(x=>x.textContent==='Ajouter une personne')`);
// the button moves down once the second person shows: wait for it before the next click
await b.wait(`document.querySelectorAll('fieldset.person').length === 2`, 3000);
await sleep(300);
await clickEl(`[...document.querySelectorAll('.studio-panel .text-btn')].find(x=>x.textContent==='Ajouter une personne')`);
await b.wait(`document.querySelectorAll('fieldset.person').length === 3`, 3000);
check((await lines()).length === 3, "three people");
check(!(await b.ev(`[...document.querySelectorAll('.studio-panel .text-btn')].some(x=>x.textContent==='Ajouter une personne')`)), "no fourth person can be added");

// the English page says it in English
await b.go(`${base}/en/configurateur?r=living&s=arch&w=80&h=160&f=brass&y=100&fresh=1`);
for (let i = 0; i < 40 && !(await b.ev(`!!${canvas}`)); i++) await sleep(250);
await sleep(1500);
await clickEl(tab("view"));
await sleep(400);
const en = (await lines())[0];
check(en === "At 1.65 m you see yourself from head to knees.", `the English sentence: "${en}"`);

check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);
