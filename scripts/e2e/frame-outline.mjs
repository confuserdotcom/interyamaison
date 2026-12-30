// What the atelier makes is all the studio offers (CON-167): a mirror's edge is gold, silver, matte black or none, and
// follows the glass. No wooden frame, no panel around the mirror, no anti-fog. An old link that asks for one opens on
// the same mirror without it.
// usage: node scripts/e2e/frame-outline.mjs http://localhost:3112 [width] [height] [shotDir]
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844", shots] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();

const b = await open(+W, +H);
const q = (s) => b.ev(s);
const param = (k) => q(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
const rows = () => q(`Object.fromEntries([...document.querySelectorAll('.sheet-rows dt')].map((d) => [d.textContent, d.nextElementSibling?.textContent]))`);

// 1. an old link with everything that is gone
await b.go(`${root}/en/configurateur?s=round&w=90&h=90&f=oak&fo=square&fd=1&gr=1&fog=1`);
check(await b.wait(`new URLSearchParams(location.search).get("f") === "brass"`, 15000), `an oak frame becomes the gold edge (${await q("location.search")})`);
for (const k of ["fo", "fd", "gr", "ff", "fog"]) check((await param(k)) === null, `${k}= leaves the address`);
check((await param("w")) === "70", `the glass keeps its size (${await param("w")} cm)`);
let r = await rows();
check(r["Frame"] === "Gold" && !("Frame shape" in r), `the summary says so (${r["Frame"]})`);
check(!/anti-fog/i.test(JSON.stringify(r)), "and names no anti-fog");

// 2. what is offered
const offered = await q(`[...document.querySelectorAll('input[name=frame]')].map((i) => i.parentElement.textContent.trim()).join()`);
check(offered.split(",").length === 4 && ["Gold", "Silver", "Matt black"].every((x) => offered.includes(x)), `gold, silver, matte black or none (${offered})`);
check(await q(`!document.querySelector('input[name=outline], input[name=fill], [data-fold=outline]')`), "no frame shape to pick");
check(await q(`![...document.querySelectorAll('.studio-panel label')].some((l) => /anti-fog|raised|double/i.test(l.textContent))`), "no anti-fog, raised glass or double line");

// 3. each edge is picked, drawn and named
for (const [id, name] of [["silver", "Silver"], ["black", "Matt black"], ["brass", "Gold"]]) {
  await q(`[...document.querySelectorAll('input[name=frame]')].find((i) => i.parentElement.textContent.trim() === "${name}").click()`);
  check(await b.wait(`(new URLSearchParams(location.search).get("f") ?? "brass") === "${id}"`), `${name} goes in the address`);
  r = await rows();
  check(r["Frame"] === name, `the summary names it (${r["Frame"]})`);
  if (shots) { await sleep(1200); await b.shot(`${shots}/edge-${id}-${W}x${H}.png`); }
}

// 4. bigger mirror, bigger edge: it has no size of its own
await b.go(`${root}/fr/configurateur?s=arch&w=80&h=160&f=black`);
await sleep(600);
check((await param("f")) === "black" && (await param("fo")) === null, "a plain link stays as it is");

await b.close();
process.exit(done() ? 1 : 0);
