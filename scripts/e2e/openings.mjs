// The catalogue's opening (CON-368, CON-369), against a running build:
//   node scripts/e2e/openings.mjs http://localhost:3112 390 844 fr
// The film is the main catalogue's default (owner, 2026-12-22): its first frame is the page's main
// photo (LCP), the video comes after load, plays over it and fades in once playing, pauses off
// screen, and is never asked for under reduced motion or Save-Data. The old switch links
// (?opening=film, ?opening=wall) show the same page. A category keeps its own photo and no film.
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const tag = `${W}px ${lang}`;
const { check, done } = checker();
const url = (q) => `${base}/${lang}/catalogue${q}`;
// the opening stays under the title: what is drawn at the title's middle is the title itself
// what sits on top at the title's middle: "" when it is the title block, else what covers it and where, so a rare failure says why (CON-410)
const onTop = `(() => { const h = document.querySelector('.cat-hero h1'); const r = h.getBoundingClientRect(); const x = r.left + Math.min(r.width / 2, 60), y = r.top + r.height / 2; const e = document.elementFromPoint(x, y); if (e?.closest('.cat-hero-in')) return ''; return (e ? e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') : 'nothing') + ' at ' + Math.round(x) + ',' + Math.round(y) + ', scrollY ' + Math.round(scrollY) + ', opening ' + document.documentElement.dataset.opening; })()`;

async function page(q, { reduce = false, saveData = false } = {}) {
  const b = await open(+W, +H, { reduce });
  await b.send("Network.enable");
  const videos = [];
  b.on("Network.requestWillBeSent", (p) => { if (/\/opening\/.+\.mp4/.test(p.request.url)) videos.push(p.request.url); });
  if (saveData) await b.send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } })" });
  // the page's main picture, as the browser judges it
  await b.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__lcp = null; new PerformanceObserver((l) => { const e = l.getEntries().at(-1); window.__lcp = e && (e.element ? e.element.tagName + (e.element.className ? '.' + String(e.element.className).split(' ')[0] : '') : null) + ' ' + (e?.url ?? ''); }).observe({ type: 'largest-contentful-paint', buffered: true });" });
  await b.go(url(q), { wait: 3500 });
  return { b, videos };
}

// the film, and the same page behind the old switch links
for (const q of ["", "?opening=wall"]) {
  const { b, videos } = await page(q);
  await sleep(1500);
  const r = await b.ev(`(() => { const v = document.querySelector('[data-film]'); const img = document.querySelector('.cat-hero-pic img'); return { pic: getComputedStyle(document.querySelector('.cat-hero-pic')).visibility, first: img?.currentSrc ?? '', muted: v?.muted, inline: v?.playsInline, loop: v?.loop, preload: v?.getAttribute('preload'), playing: !!v && !v.paused, shown: v?.hasAttribute('data-playing'), lcp: window.__lcp, wall: !!document.querySelector('[data-wall]') }; })()`);
  const what = `${tag} film${q ? ` (${q})` : ""}`;
  check(r.pic === "visible" && !r.wall, `${what}: the banner's place is drawn, no wall`);
  check(/opening%2Fmirrors-16x9\.webp|\/opening\/mirrors-16x9\.webp/.test(r.first), `${what}: the main photo is the film's first frame (${r.first.slice(-60)})`);
  check(/^IMG/.test(r.lcp ?? "") && /mirrors-16x9/.test(r.lcp ?? ""), `${what}: the first frame is the page's main picture (${r.lcp})`);
  check(r.muted && r.inline && r.loop && r.preload === "none", `${what}: muted, inline, looping, nothing loaded until asked`);
  check(videos.length === 1 && videos[0].includes("mirrors-16x9.mp4") && r.playing && r.shown, `${what}: one video, after load, playing and shown (${videos.length}, ${r.playing}, ${r.shown})`);
  { const hit = await b.ev(onTop); check(hit === "", `${what}: the title is drawn over the film, not under it${hit ? ` (${hit})` : ""}`); }
  await b.ev("scrollTo(0, document.body.scrollHeight); true");
  await sleep(800);
  check(await b.ev("document.querySelector('[data-film]').paused"), `${what}: paused once scrolled away`);
  check(b.errors.length === 0, `${what}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
  b.close();
}
for (const [name, o] of [["reduced motion", { reduce: true }], ["Save-Data", { saveData: true }]]) {
  const { b, videos } = await page("", o);
  await sleep(1500);
  const r = await b.ev(`(() => { const v = document.querySelector('[data-film]'); const img = document.querySelector('.cat-hero-pic img'); return { first: /mirrors-16x9/.test(img?.currentSrc ?? ''), src: v?.currentSrc ?? '', shown: v?.hasAttribute('data-playing') }; })()`);
  check(r.first && !r.src && !r.shown && videos.length === 0, `${tag} film, ${name}: the first frame only, no video asked for (${videos.length})`);
  b.close();
}
// a category keeps its own photo: it says which family the visitor is in
{
  const b = await open(+W, +H);
  await b.go(`${base}/${lang}/catalogue/miroirs`, { wait: 3000 });
  const r = await b.ev(`({ film: !!document.querySelector('[data-film]'), first: document.querySelector('.cat-hero-pic img')?.currentSrc ?? '' })`);
  check(!r.film && r.first && !/mirrors-16x9/.test(r.first), `${tag} category: its own photo, no film`);
  b.close();
}

process.exit(done() ? 1 : 0);
