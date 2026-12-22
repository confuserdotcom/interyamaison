// Proves a stylesheet refactor changed nothing on screen: records the computed style of every
// element of the public pages at 390×844 and 1440×900, then compares two recordings (CON-352).
// Computed styles, not screenshots: no noise from images or animation, and a difference names
// the element and the property.
//
//   node scripts/e2e/css-same.mjs record before.json   # build A running on BASE (default :3115)
//   node scripts/e2e/css-same.mjs record after.json    # build B on the same port
//   node scripts/e2e/css-same.mjs compare before.json after.json

import { readFileSync, writeFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const BASE = process.env.BASE ?? "http://localhost:3115";
const PAGES = [
  "/fr", "/fr/catalogue", "/fr/catalogue/miroirs", "/fr/produit/miroir-organique-laiton", "/fr/produit/neon-salam",
  "/fr/panier", "/fr/commande", "/fr/configurateur", "/fr/conseil", "/fr/realisations", "/fr/journal",
  "/fr/pieces", "/fr/photo", "/fr/creer", "/en", "/en/produit/neon-salam",
];
const SIZES = [[390, 844], [1440, 900]];

// every element: a stable path, and every computed property (pseudo-elements too)
const GRAB = `(() => {
  const path = (e) => { const p = []; for (; e && e !== document.documentElement; e = e.parentElement) { const i = e.parentElement ? [...e.parentElement.children].indexOf(e) : 0; p.unshift(e.tagName.toLowerCase() + (e.classList.length ? "." + [...e.classList].join(".") : "") + ":" + i); } return p.join(">"); };
  const style = (e, pseudo) => { const s = getComputedStyle(e, pseudo); const o = {}; for (let i = 0; i < s.length; i++) { const k = s[i]; o[k] = s.getPropertyValue(k); } return o; };
  const out = {};
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("canvas, svg defs, script, style, noscript, link, next-route-announcer")) continue;
    const p = path(e);
    out[p] = style(e);
    for (const ps of ["::before", "::after"]) { const s = getComputedStyle(e, ps); if (s.content && s.content !== "none" && s.content !== "normal") out[p + ps] = style(e, ps); }
  }
  return out;
})()`;

async function record(file) {
  const all = {};
  for (const [w, h] of SIZES) {
    const b = await open(w, h, { reduce: true, noWebgl: true });
    for (const page of PAGES) {
      await b.go(BASE + page, { wait: 3500 });
      // the reveal-on-scroll motion: walk the page so every section has entered once
      await b.ev("(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){scrollTo(0,y);await new Promise(r=>setTimeout(r,40))}scrollTo(0,0)})()");
      await sleep(800);
      all[`${w} ${page}`] = await b.ev(GRAB);
      console.log(`${w} ${page}: ${Object.keys(all[`${w} ${page}`] ?? {}).length} elements`);
    }
    await b.close();
  }
  writeFileSync(file, JSON.stringify(all));
}

function compare(a, b) {
  const A = JSON.parse(readFileSync(a, "utf8"));
  const B = JSON.parse(readFileSync(b, "utf8"));
  let diffs = 0;
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = A[key] ?? {}, y = B[key] ?? {};
    for (const el of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (el.includes("next-route-announcer")) continue; // recordings made before it was left out
      if (!x[el] || !y[el]) { if (diffs++ < 40) console.log(`${key}: ${x[el] ? "gone" : "new"} ${el.slice(-120)}`); continue; }
      for (const prop of Object.keys(x[el])) {
        if (x[el][prop] !== y[el][prop] && diffs++ < 40) console.log(`${key}: ${el.slice(-100)} ${prop}: ${x[el][prop]} -> ${y[el][prop]}`);
      }
    }
  }
  console.log(diffs ? `${diffs} differences` : "identical: every element, every property, both sizes");
  process.exit(diffs ? 1 : 0);
}

const [cmd, f1, f2] = process.argv.slice(2);
if (cmd === "record" && f1) await record(f1);
else if (cmd === "compare" && f1 && f2) compare(f1, f2);
else { console.log("usage: css-same.mjs record <file> | compare <a> <b>"); process.exit(2); }
