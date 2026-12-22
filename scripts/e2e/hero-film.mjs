// The home hero's film (CON-412), against a running build:
//   node scripts/e2e/hero-film.mjs http://localhost:3112 1440 900 fr
// Wide screens: the still is the film's first frame and the page's main picture; the film comes after
// load, plays, waits while the page covers it, stops with its button (by keyboard too), and every word
// over it stays readable at every moment. Never asked for under reduced motion or Save-Data.
// Upright screens: only the photo, until the vertical film exists. SHOTS_DIR=<folder> keeps pictures.
import { join } from "node:path";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const tag = `${W}px ${lang}`;
const wide = +W > +H;
const { check, done } = checker();

async function page({ reduce = false, saveData = false, slowStart = false } = {}) {
  const b = await open(+W, +H, { reduce });
  await b.send("Network.enable");
  const films = new Set(), stills = new Set();
  b.on("Network.requestWillBeSent", ({ request: { url } }) => {
    if (/\/hero\/.+\.mp4/.test(url)) films.add(url);
    if (/hero%2Ffilm|bain-organique-led.*w=(1080|1440|1920|2400|390|640|828)/.test(url)) stills.add(url);
  });
  if (saveData) await b.init("Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } })");
  if (slowStart) await b.init("{ const c = new EventTarget(); c.effectiveType = '3g'; c.saveData = false; window.__net = c; Object.defineProperty(navigator, 'connection', { value: c }); }");
  await b.init("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });");
  await b.go(`${base}/${lang}`, { wait: 1500 });
  return { b, films, stills };
}
const FILM = "document.querySelector('[data-hero-film]')";
const still = "document.querySelector('.hero-media img').currentSrc";

{
  const { b, films, stills } = await page();
  if (!wide) {
    await sleep(1500);
    check((await b.ev(still)).includes("bain-organique-led"), `${tag}: the photo`);
    check(films.size === 0 && !(await b.ev(`!!${FILM}`)), `${tag}: no film asked for`);
  } else {
    check((await b.ev(still)).includes("film-16x9"), `${tag}: the still is the film's first frame`);
    check(await b.wait(`${FILM} && !${FILM}.paused && ${FILM}.currentTime > 0.3`), `${tag}: the film plays`);
    const v = await b.ev(`({ muted: ${FILM}.muted, inline: ${FILM}.playsInline, loop: ${FILM}.loop, hidden: ${FILM}.getAttribute('aria-hidden'), start: performance.getEntriesByType('resource').find((e) => /\\/hero\\/.+mp4/.test(e.name))?.startTime, load: performance.timing.loadEventStart - performance.timing.navigationStart })`);
    check(v.muted && v.inline && v.loop && v.hidden === "true", `${tag}: muted, inline, looping, hidden from screen readers`);
    check(films.size === 1 && v.start >= v.load - 1, `${tag}: one film, asked for after the page loaded (${Math.round(v.start)} ms, load ${v.load} ms)`);

    // under the page it waits, though the pinned hero never leaves the screen
    await b.ev("scrollTo({ top: innerHeight * 1.5, behavior: 'instant' }); true");
    check(await b.wait(`${FILM}.paused`, 2000), `${tag}: waits while the page covers it`);
    await b.ev("scrollTo({ top: 0, behavior: 'instant' }); true");
    check(await b.wait(`!${FILM}.paused`, 2000), `${tag}: plays again back at the top`);

    // the button, by keyboard
    const btn = "document.querySelector('.hero-film-toggle')";
    const size = await b.ev(`(() => { const r = ${btn}.getBoundingClientRect(); return Math.min(r.width, r.height); })()`);
    const names = [await b.ev(`${btn}.getAttribute('aria-label')`)];
    await b.ev(`${btn}.focus(); true`);
    await b.key("Enter");
    check(await b.wait(`${FILM}.paused`, 2000), `${tag}: the button pauses it`);
    names.push(await b.ev(`${btn}.getAttribute('aria-label')`));
    check(size >= 44 && names[0] && names[1] && names[0] !== names[1], `${tag}: the button is ${size} px and says what it does (${names.join(" / ")})`);

    // readable at every moment: the film held at each time, the words hidden, and the ground behind each
    // block of words measured against its own colour. The lightest 2 % is left out: thin glints between words.
    await b.ev("scrollTo({ top: 0, behavior: 'instant' }); true");
    await sleep(300);
    const words = await b.ev(`[...document.querySelectorAll('.hero-h .enter-line > span, .hero-p, .hero-fact, .hero-link, .site-header a, .site-header button')].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest("[inert]") && e.textContent.trim()).map((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), s = getComputedStyle(e), px = parseFloat(s.fontSize); const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.fillStyle = s.color; c.fillRect(0, 0, 1, 1); const [R, G, B, A] = c.getImageData(0, 0, 1, 1).data; return { t: e.textContent.trim().slice(0, 18), x: r.x, y: r.y, w: Math.min(r.width, document.documentElement.clientWidth - r.x), h: r.height, rgb: [R, G, B], a: A / 255, need: px >= 24 ? 3 : 4.5 }; }).filter((r) => r.w > 4 && r.h > 4 && r.x >= 0 && r.y >= 0 && r.y + r.h <= innerHeight)`);
    const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (r, g, bl) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl);
    const file = join(process.env.SHOTS_DIR ?? tmpdir(), `hero-film-${W}-${lang}-${process.pid}`);
    const style = "document.head.insertAdjacentHTML('beforeend', '<style id=nowords>.hero-in, .site-header { visibility: hidden !important }</style>'); true";
    let worst = { ratio: 99 };
    const length = await b.ev(`${FILM}.duration`);
    for (let t = 0.1; t < length; t += 1.03) {
      await b.ev(`new Promise((r) => { ${FILM}.addEventListener('seeked', () => requestAnimationFrame(() => requestAnimationFrame(() => r(true))), { once: true }); ${FILM}.currentTime = ${t}; })`);
      await sleep(650); // the sunlit moment's shade eases in
      if (process.env.SHOTS_DIR) await b.shot(`${file}-${t.toFixed(1)}.png`);
      await b.ev(style);
      await b.shot(`${file}.png`);
      await b.ev("document.getElementById('nowords').remove(); true");
      const { data, info } = await sharp(`${file}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const w of words) {
        const px = [];
        for (let y = Math.ceil(w.y); y < w.y + w.h; y += 2) for (let x = Math.ceil(w.x); x < w.x + w.w; x += 2) { const i = (y * info.width + x) * 3; px.push([lum(data[i], data[i + 1], data[i + 2]), i]); }
        px.sort((p, q) => p[0] - q[0]);
        const [ground, i] = px[Math.floor(px.length * 0.98)] ?? [0, 0];
        // the words are partly see-through: what is seen is their colour over that ground
        const seen = lum(...w.rgb.map((c, k) => c * w.a + data[i + k] * (1 - w.a)));
        const ratio = (Math.max(seen, ground) + 0.05) / (Math.min(seen, ground) + 0.05);
        if (ratio / w.need < worst.ratio / (worst.need ?? 1)) worst = { ratio, need: w.need, t, words: w.t };
      }
    }
    check(words.length >= 5 && worst.ratio >= worst.need, `${tag}: every word readable all along (hardest: "${worst.words}" at ${worst.t?.toFixed(1)} s, ${worst.ratio.toFixed(2)}:1, needs ${worst.need}:1)`);
  }
  check(stills.size === 1, `${tag}: one still downloaded, the one shown (${stills.size})`);
  check((await b.ev("window.__cls")) < 0.02, `${tag}: nothing shifts (${await b.ev("window.__cls")})`);
  check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
  b.close();
}

for (const [name, o] of [["reduced motion", { reduce: true }], ["Save-Data", { saveData: true }]]) {
  const { b, films } = await page(o);
  await sleep(1500);
  check(films.size === 0 && !(await b.ev("!!document.querySelector('.hero-film-toggle')")), `${tag}, ${name}: the still only, no film, no button`);
  b.close();
}
// the browser first takes the line for a slow one, then sees it is not: the film comes then
if (wide) {
  const { b, films } = await page({ slowStart: true });
  await sleep(1000);
  const before = films.size;
  await b.ev("window.__net.effectiveType = '4g'; window.__net.dispatchEvent(new Event('change')); true");
  check(before === 0 && await b.wait(`${FILM} && !${FILM}.paused && ${FILM}.currentTime > 0.3`), `${tag}: no film while the line looks slow, then it plays once it is not`);
  b.close();
}
process.exit(done() ? 1 : 0);
