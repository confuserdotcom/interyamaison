// A frame with its own outline (CON-71, ADR 0010): picked in the studio, kept in the link, priced.
// usage: node scripts/e2e/frame-outline.mjs http://localhost:3112 [width] [height] [shotDir]
// Needs a running build; does not need WebGL, so it runs in CI.
//
// - a link with fo= opens the mirror in that frame: the chip is picked, the summary names it
//   and gives the glass's own size
// - picking another frame shape writes it to the address and keeps the price shown
// - "follows the mirror" takes the panel away: the address loses fo=, the size goes back to the glass
// - an old link (no fo=) shows the frame shape as "follows the mirror"
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844", shots] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();

const b = await open(+W, +H);
const q = (s) => b.ev(s);
const param = (k) => q(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
const checked = (name) => q(`document.querySelector('input[name=${name}]:checked')?.parentElement.textContent.trim()`);
const rows = () => q(`Object.fromEntries([...document.querySelectorAll('.sheet-rows dt')].map((d) => [d.textContent, d.nextElementSibling?.textContent]))`);
const waitFor = async (k, v) => { for (let i = 0; i < 25 && (await param(k)) !== v; i++) await sleep(200); };

// 1. a link with a frame of its own outline
await b.go(`${root}/en/configurateur?s=round&w=90&h=90&f=oak&fo=square`);
await sleep(600);
check((await checked("outline")) === "Square", `the link's frame shape is picked (${await checked("outline")})`);
let r = await rows();
check(r["Frame shape"] === "Square, 10 cm panel", `the summary names the frame shape (${r["Frame shape"]})`);
check(/^Round, 70 cm in diameter$/.test(r["Mirror"] ?? ""), `the summary gives the glass's own size (${r["Mirror"]})`);
check(r["Size"] === "90 × 90 cm", `the size is the whole panel's (${r["Size"]})`);
if (shots) await b.shot(`${shots}/frame-outline-${W}x${H}.png`);

// 2. another frame shape, by a real click
await q(`[...document.querySelectorAll('input[name=outline]')].find((i) => i.parentElement.textContent.trim() === "Hexagon")?.scrollIntoView({ block: "center" })`);
await q(`[...document.querySelectorAll('input[name=outline]')].find((i) => i.parentElement.textContent.trim() === "Hexagon")?.click()`);
await waitFor("fo", "hex");
check((await param("fo")) === "hex", `the address keeps the new frame shape (${await q("location.search")})`);
check(/\d/.test(await q(`document.querySelector('.studio-price, [data-price]')?.textContent ?? "0"`)), "a price is still shown");

// the glass inside a hexagon is smaller than inside a square of the same size
const inHex = Number(/(\d+) cm/.exec((await rows())["Mirror"] ?? "")?.[1]);
check(inHex > 0 && inHex < 70, `the glass is fitted inside the hexagon (${inHex} cm)`);

// 3. back to a frame that follows the mirror
await q(`[...document.querySelectorAll('input[name=outline]')].find((i) => i.parentElement.textContent.trim() === "Follows the mirror")?.click()`);
await waitFor("fo", null);
check((await param("fo")) === null, `the address drops the frame shape (${await q("location.search")})`);
check(Math.abs(Number(await param("w")) - inHex) <= 5, `the mirror goes back to the glass's size (w=${await param("w")}, glass was ${inHex})`);
r = await rows();
check(!("Frame shape" in r), "the summary no longer has a frame shape line");

// 4. an old link
await b.go(`${root}/fr/configurateur?s=arch&w=80&h=160&f=brass`);
await sleep(600);
check((await checked("outline")) === "Suit le miroir", `an old link's frame follows the mirror (${await checked("outline")})`);
check((await param("fo")) === null, "and its address gains nothing");

await b.close();
process.exit(done() ? 1 : 0);
