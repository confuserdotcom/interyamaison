// A frame with its own outline (CON-71, ADR 0010), and its extras (CON-84, ADR 0011):
// picked in the studio, kept in the link, priced.
// usage: node scripts/e2e/frame-outline.mjs http://localhost:3112 [width] [height] [shotDir]
// Needs a running build; does not need WebGL, so it runs in CI.
//
// - a link with fo= opens the mirror in that frame: the chip is picked, the summary names it
//   and gives the glass's own size
// - picking another frame shape writes it to the address and keeps the price shown
// - "follows the mirror" takes the panel away: the address loses fo=, the size goes back to the glass
// - an old link (no fo=) shows the frame shape as "follows the mirror"
// - an open frame on spacers, raised glass and a double line: picked, in the link, in the summary,
//   and a raised glass is refused once the frame is open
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
// on a phone, picking in "Frame and glass" flies the camera to the close-up and the sheet redraws
// under it: a click sent in that moment can find no input. Click again until the address answers.
const until = async (click, k, v) => { for (let i = 0; i < 5 && (await param(k)) !== v; i++) { await click(); await waitFor(k, v); } };

// 1. a link with a frame of its own outline
await b.go(`${root}/en/configurateur?s=round&w=90&h=90&f=oak&fo=square&fd=1`);
await sleep(600);
check((await checked("outline")) === "Square", `the link's frame shape is picked (${await checked("outline")})`);
let r = await rows();
check(r["Frame shape"] === "Square, 10 cm panel", `the summary names the frame shape (${r["Frame shape"]})`);
check(/^Round, 70 cm in diameter$/.test(r["Mirror"] ?? ""), `the summary gives the glass's own size (${r["Mirror"]})`);
check(r["Size"] === "90 × 90 cm", `the size is the whole panel's (${r["Size"]})`);
if (shots) await b.shot(`${shots}/frame-outline-${W}x${H}.png`);

// 2. another frame shape, by a real click
await q(`[...document.querySelectorAll('input[name=outline]')].find((i) => i.parentElement.textContent.trim() === "Hexagon")?.scrollIntoView({ block: "center" })`);
await until(() => q(`[...document.querySelectorAll('input[name=outline]')].find((i) => i.parentElement.textContent.trim() === "Hexagon")?.click()`), "fo", "hex");
check((await param("fo")) === "hex", `the address keeps the new frame shape (${await q("location.search")})`);
check(/\d/.test(await q(`document.querySelector('.studio-price, [data-price]')?.textContent ?? "0"`)), "a price is still shown");

// the glass inside a hexagon is smaller than inside a square of the same size
const inHex = Number(/(\d+) cm/.exec((await rows())["Mirror"] ?? "")?.[1]);
check(inHex > 0 && inHex < 70, `the glass is fitted inside the hexagon (${inHex} cm)`);

// 3. back to a frame that follows the mirror
await until(() => q(`[...document.querySelectorAll('input[name=outline]')].find((i) => i.parentElement.textContent.trim() === "Follows the mirror")?.click()`), "fo", null);
check((await param("fo")) === null, `the address drops the frame shape (${await q("location.search")})`);
check(Math.abs(Number(await param("w")) - inHex) <= 5, `the mirror goes back to the glass's size (w=${await param("w")}, glass was ${inHex})`);
r = await rows();
check(!("Frame shape" in r), "the summary no longer has a frame shape line");

// 4. an old link
await b.go(`${root}/fr/configurateur?s=arch&w=80&h=160&f=brass`);
await sleep(600);
check((await checked("outline")) === "Suit le miroir", `an old link's frame follows the mirror (${await checked("outline")})`);
check((await param("fo")) === null, "and its address gains nothing");

// 5. the frame's extras (CON-84)
const pick = (name, label) => q(`[...document.querySelectorAll('input[name=${name}]')].find((i) => i.parentElement.textContent.trim() === ${JSON.stringify(label)})?.click()`);
const box = (label) => `[...document.querySelectorAll('label.chip')].find((x) => x.textContent.trim() === ${JSON.stringify(label)})?.querySelector('input')`;
const toggle = (label) => q(`${box(label)}?.click()`);
const pressed = (label) => q(`String(${box(label)}?.checked ?? "absent")`);
await b.go(`${root}/en/configurateur?s=round&w=90&h=90&f=oak&fo=square&fd=1`);
await sleep(600);
const before = await q(`document.querySelector('.studio-price, [data-price]')?.textContent`);
await until(() => toggle("Raised glass"), "gr", "1");
check((await param("gr")) === "1", `raised glass goes in the address (${await q("location.search")})`);
check(/raised glass/.test((await rows())["Mirror"] ?? ""), `the summary says the glass is raised (${(await rows())["Mirror"]})`);
// the double line is no longer offered (CON-167): a link that has one keeps it
check((await pressed("Double line")) === "absent" && (await param("fd")) === "1", "an old link keeps its double line, which is no longer offered");
check(/double line/.test((await rows())["Frame"] ?? ""), `the summary names the double line (${(await rows())["Frame"]})`);
check((await q(`document.querySelector('.studio-price, [data-price]')?.textContent`)) !== before, "the price changes with the extras");
await until(() => pick("fill", "Open, on spacers"), "ff", "open");
check((await param("ff")) === "open", "an open frame goes in the address");
check((await param("gr")) === null, "an open frame has no panel to raise the glass on: gr= goes");
check((await pressed("Raised glass")) === "absent", "and the raised-glass switch is gone");
check(/open frame at 10 cm, 8 spacers/.test((await rows())["Frame shape"] ?? ""), `the summary counts the spacers (${(await rows())["Frame shape"]})`);
if (shots) await b.shot(`${shots}/frame-extras-${W}x${H}.png`);
// a frame that follows the mirror has no panel: nothing to open, and no fill chips
await until(() => pick("outline", "Follows the mirror"), "fo", null);
check((await param("ff")) === null, "a frame that hugs the glass drops the open fill");
check((await param("fd")) === "1", "but keeps its double line");

await b.close();
process.exit(done() ? 1 : 0);
