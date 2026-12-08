// The studio's field numbers (CON-9): one "studio_perf" event per visit, with nothing personal in it.
// usage: node scripts/e2e/studio-perf.mjs http://localhost:3112 [width] [height]
// Needs a running build. Two visits:
//   1. a normal browser: the 3D view (or the flat drawing, on a CI runner whose Chrome has no GPU);
//      the event carries the time to the first frame and the quality steps
//   2. a browser with WebGL turned off: the studio still works on the flat drawing (it used to
//      fail the whole page), and the event says why the flat drawing was shown
// Either way exactly one event is made, when the visitor leaves the studio.
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();
// every key the event may carry: anything else could be personal (an address, a text, a device)
const ALLOWED = new Set(["ready_ms", "set_ms", "start_tier", "tier", "fps", "slow", "frames", "flat", "flat_reason", "nav"]);

async function visit(noWebgl) {
  const tag = `${W}×${H}${noWebgl ? " no WebGL" : ""}`;
  const b = await open(+W, +H, { noWebgl });
  const lang = noWebgl ? "fr" : "en";
  if (noWebgl) {
    await b.go(`${root}/fr/creer`);
    await b.click('a.create-card[href^="/fr/configurateur"]');
  } else {
    await b.go(`${root}/en/configurateur?type=neon&text=Private%20name&r=living`);
  }
  const started = await b.wait(`!!window.__studioCost || !!document.querySelector('[data-flat]')?.offsetHeight`, 15000);
  check(started, `${tag} the studio shows the 3D view or the flat drawing`);
  if (noWebgl) {
    check(await b.ev(`!!document.querySelector('[data-flat]')?.offsetHeight && !document.querySelector('canvas')`), `${tag} the flat drawing replaces the 3D view`);
    check(await b.ev(`!!document.querySelector('.studio-amount')`), `${tag} the rest of the studio still works (price shown)`);
  }
  await sleep(1500);
  check(await b.ev(`window.__studioPerf === undefined`), `${tag} nothing is sent while the visitor is still in the studio`);

  // leave through a link of the site (no page load): the studio closes and says what it measured
  const href = await b.ev(`(() => { const a = [...document.querySelectorAll('a[href^="/${lang}/"]')].find((a) => !a.href.includes('configurateur')); a?.click(); return a?.getAttribute('href'); })()`);
  check(!!href, `${tag} a link out of the studio (${href})`);
  check(await b.wait(`!!window.__studioPerf`, 8000), `${tag} leaving the studio makes the event`);
  const e = await b.ev(`window.__studioPerf`);
  console.log(`     ${JSON.stringify(e)}`);
  if (e) {
    const extra = Object.keys(e).filter((k) => !ALLOWED.has(k));
    check(extra.length === 0, `${tag} only timings and steps are sent ${JSON.stringify(extra)}`);
    check(!JSON.stringify(e).includes("Private"), `${tag} the design itself is not sent`);
    check(e.nav === "load", `${tag} the visit began on the studio (nav ${e.nav})`);
    check(Number.isInteger(e.frames) && e.frames >= 0, `${tag} frames counted (${e.frames})`);
    if (noWebgl) {
      check(e.flat === true && e.flat_reason === "no_webgl", `${tag} the event says the flat drawing was shown for lack of WebGL (${e.flat_reason})`);
    } else if (e.flat) {
      check(e.flat_reason === "no_webgl", `${tag} the flat view says why (${e.flat_reason})`);
    } else {
      check(e.flat_reason === undefined, `${tag} no flat reason when the 3D view ran`);
      check(e.ready_ms > 0 && e.ready_ms < 60000, `${tag} time to the first frame (${e.ready_ms} ms)`);
      check([0, 1, 2].includes(e.start_tier) && [0, 1, 2].includes(e.tier), `${tag} the quality steps (${e.start_tier} → ${e.tier})`);
      // A CI runner draws with software WebGL: every gap after the first frame can pass the
      // 250 ms pause cut (lib/analytics/studioPerf.ts), so 0 frames is a true answer there.
      // What must hold everywhere: a frame rate exactly when frames were counted.
      check(e.frames > 0 ? e.fps > 0 : e.fps === undefined, `${tag} frame rate matches the frames counted (${e.fps} fps over ${e.frames} frames)`);
    }
  }
  // once per visit: going on through the site sends nothing more
  await b.ev(`window.__studioPerf = 'seen'`);
  await sleep(1000);
  check(await b.ev(`window.__studioPerf === 'seen'`), `${tag} one event per visit`);
  // without WebGL, three.js and React say so in the console: expected, anything else is not
  const errors = b.errors.filter((m) => !(noWebgl && /webgl/i.test(m)));
  check(errors.length === 0, `${tag} no console errors ${JSON.stringify(errors.slice(0, 3))}`);
  b.close();
}

await visit(false);
await visit(true);
process.exit(done() ? 1 : 0);
