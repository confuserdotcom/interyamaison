// The redesign proof's pictures (CON-376, docs/quality/redesign-proof.md): the five pages the
// "Real, not template" work changes, at 390×844 and 1440×900, in French. For each page and size:
//   <out>/<page>-<w>.png        the first screen, as the blind 5-second test shows it
//   <out>/<page>-<w>-full.png   the whole page, for the before/after in the pull requests
// and one line of counts: neon lines and uppercase headings on the page, the two things CON-372
// changes, so "before" and "after" are numbers as well as pictures.
//
//   node scripts/quality/proof-shots.mjs http://localhost:3112 docs/quality/proof/before
//
// Run it on a production build. Reduced motion is on, so every picture is the page at rest.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { open, sleep } from "../e2e/browser.mjs";

const [base = "http://localhost:3112", out = "proof-shots"] = process.argv.slice(2);
const PAGES = [
  ["home", "/fr"],
  ["catalogue", "/fr/catalogue"],
  ["product", "/fr/produit/miroir-organique-laiton"],
  ["atelier", "/fr/atelier"],
  ["sur-mesure", "/fr/sur-mesure"],
];
mkdirSync(out, { recursive: true });

const rows = [];
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const b = await open(w, h, { reduce: true });
  for (const [name, path] of PAGES) {
    await b.go(`${base}${path}`, { wait: 2500 });
    // let lazy photos load, then come back to the top: the first screen is what a visitor sees first
    await b.ev(`(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); return true; })()`);
    await sleep(800);
    const n = await b.ev(`(() => {
      const shown = (e) => e.checkVisibility();
      const lines = [...document.querySelectorAll(".neon-line")].filter(shown).length;
      const heads = [...document.querySelectorAll("main h1, main h2, main h3")].filter(shown);
      const upper = heads.filter((e) => getComputedStyle(e).textTransform === "uppercase" || (e.textContent.trim().length > 3 && e.textContent === e.textContent.toUpperCase())).length;
      return { lines, heads: heads.length, upper };
    })()`);
    rows.push({ page: name, width: w, ...n });
    await b.shot(join(out, `${name}-${w}.png`));
    await b.shot(join(out, `${name}-${w}-full.png`), { full: true });
  }
  b.close();
}
console.log("page        width  neon lines  headings  uppercase");
for (const r of rows) console.log(`${r.page.padEnd(11)} ${String(r.width).padStart(5)}  ${String(r.lines).padStart(10)}  ${String(r.heads).padStart(8)}  ${String(r.upper).padStart(9)}`);
console.log(`pictures in ${out}`);
