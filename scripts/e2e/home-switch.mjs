// The home page's light switch and brand line, against a running build:
//   node scripts/e2e/home-switch.mjs http://localhost:3112 1440 900 fr
// The headline fits its screen. The wall waits unlit, the switch is a real one: mouse, keyboard, fast
// presses, a finger-sized target, a name and a state for screen readers. Under reduced motion it still
// works, and without scripts the wall is lit. SHOTS_DIR=<folder> keeps pictures.
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const { check, done } = checker();
const SW = "document.querySelector('.wall-switch')";
const glow = "Number(getComputedStyle(document.querySelector('.piece-glow')).opacity)";
const on = `${SW}.getAttribute('aria-checked') === 'true'`;
// the light fades over 0.5 s, longer on a slow runner: wait for the end of the fade, not for a fixed time
const LIT = `${on} && ${glow} === 1`, UNLIT = `!(${on}) && ${glow} === 0`;

for (const reduce of [false, true]) {
  const tag = `${W}px ${lang}${reduce ? ", reduced motion" : ""}`;
  const b = await open(+W, +H, { reduce });
  const shot = async (name) => process.env.SHOTS_DIR && !reduce && b.shot(join(process.env.SHOTS_DIR, `${name}-${W}-${lang}.png`));
  await b.go(`${base}/${lang}`, { wait: 2600 });
  await shot("hero");
  const fit = await b.ev(`(() => { const r = [...document.querySelectorAll('.hero-h .enter-line > span')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return { rows: g.getClientRects().length, right: g.getBoundingClientRect().right }; }); return { n: r.length, rows: Math.max(...r.map((x) => x.rows)), right: Math.max(...r.map((x) => x.right)), top: document.querySelector('.hero-h').getBoundingClientRect().top, head: document.querySelector('.site-header').getBoundingClientRect().bottom, side: document.documentElement.scrollWidth }; })()`);
  check(fit.n === 2 && fit.rows === 1 && fit.right <= +W && fit.top >= fit.head && fit.side <= +W, `${tag}: the headline is two whole lines, on screen, under the menu (${JSON.stringify(fit)})`);

  // a person scrolls there with the wheel
  for (let i = 0; i < 60 && !(await b.ev(`(() => { const r = ${SW}.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 40; })()`)); i++) { await b.wheel(+H * 0.45); await sleep(120); }
  await sleep(1200);
  check(!(await b.ev(on)) && (await b.ev(glow)) === 0, `${tag}: the wall waits, unlit`);
  await shot("wall-off");
  const near = await b.ev(`(() => { const t = document.querySelector('#wall-h').getBoundingClientRect(), s = ${SW}.getBoundingClientRect(); return s.bottom - t.top; })()`);
  check(near < +H - 80, `${tag}: the title and the switch it talks about fit on one screen (${Math.round(near)} px)`);
  const size = await b.ev(`(() => { const r = ${SW}.getBoundingClientRect(); return Math.min(r.width, r.height); })()`);
  check(size >= 44 && (await b.ev(`${SW}.getAttribute('role') === 'switch' && !!${SW}.getAttribute('aria-label') && !${SW}.closest('[role=img]')`)), `${tag}: a named switch, ${Math.round(size)} px, reachable by a screen reader`);
  const click = async () => { const p = await b.ev(`(() => { const r = ${SW}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...p, button: "left", clickCount: 1 }); };
  // what the page says at the end of the wait, so a failure tells a missed click from a slow fade
  const state = () => b.ev(`'switch ' + ${SW}.getAttribute('aria-checked') + ', light ' + ${glow}`);
  await click();
  check(await b.wait(LIT), `${tag}: a click lights the wall (${await state()})`);
  await shot("wall-on");
  await click();
  check(await b.wait(UNLIT), `${tag}: a second click turns it off (${await state()})`);
  for (let i = 0; i < 5; i++) await click();
  check(await b.wait(LIT), `${tag}: five fast clicks end lit (${await state()})`);
  await b.ev(`${SW}.focus({ preventScroll: true }); true`);
  await b.key(" ");
  const off = await b.wait(UNLIT);
  await b.key("Enter");
  check(off && (await b.wait(LIT)), `${tag}: Space and Enter work it too (${await state()})`);
  await b.ev("scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }); true"); await sleep(1200);
  await shot("footer");
  check(await b.ev("(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('.site-footer .h2')); return g.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; })()"), `${tag}: the closing line fits`);
  check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
  b.close();
}

{
  const html = await (await fetch(`${base}/${lang}`)).text();
  check(/class="wall-stage" data-lit="true"/.test(html), `${lang}: without scripts the wall is lit`);
}
process.exit(done() ? 1 : 0);
