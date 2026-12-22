// The catalogue's two openings behind ?opening= (CON-368, CON-369), against a running build:
//   node scripts/e2e/openings.mjs http://localhost:3112 390 844 fr
// Without the switch: today's banner, nothing else. ?opening=film: the poster is the page's main
// picture (LCP), the video comes after load and plays, and under reduced motion or Save-Data no video
// is ever asked for. ?opening=wall: real product photos drifting, each a link that works by keyboard,
// the drift waiting while the keyboard is on it and still under reduced motion.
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

// today's banner, untouched
{
  const { b, videos } = await page("");
  const r = await b.ev(`({ mark: document.documentElement.dataset.opening ?? null, pic: getComputedStyle(document.querySelector('.cat-hero-pic')).visibility, wall: !!document.querySelector('[data-wall]'), film: !!document.querySelector('[data-film]') })`);
  check(r.mark === null && r.pic === "visible" && !r.wall && !r.film && videos.length === 0, `${tag} default: today's banner, no opening, no video (${JSON.stringify(r)})`);
  b.close();
}

// the film
{
  const { b, videos } = await page("?opening=film");
  await sleep(1500);
  const r = await b.ev(`(() => { const v = document.querySelector('[data-film]'); return { mark: document.documentElement.dataset.opening, pic: getComputedStyle(document.querySelector('.cat-hero-pic')).visibility, poster: v?.getAttribute('poster'), muted: v?.muted, inline: v?.playsInline, loop: v?.loop, preload: v?.getAttribute('preload'), playing: !!v && !v.paused, lcp: window.__lcp, preloadLink: !!document.querySelector('link[rel=preload][href*="/opening/"]') }; })()`);
  const tall = +W <= 760;
  check(r.mark === "film" && r.pic === "hidden", `${tag} film: the banner photo is never drawn`);
  { const hit = await b.ev(onTop); check(hit === "", `${tag} film: the title is drawn over the film, not under it${hit ? ` (${hit})` : ""}`); }
  check(r.poster === `/opening/mirrors-${tall ? "4x5" : "16x9"}.webp` && r.preloadLink, `${tag} film: the ${tall ? "phone's 4:5" : "wide"} poster, preloaded before the first paint`);
  check(r.muted && r.inline && r.loop && r.preload === "none", `${tag} film: muted, inline, looping, nothing loaded until asked`);
  check(/^VIDEO/.test(r.lcp ?? "") || /\/opening\/.+\.webp/.test(r.lcp ?? ""), `${tag} film: the poster is the page's main picture (${r.lcp})`);
  check(videos.length === 1 && r.playing, `${tag} film: one video, after load, playing (${videos.length}, ${r.playing})`);
  // off screen it waits
  await b.ev("scrollTo(0, document.body.scrollHeight); true");
  await sleep(800);
  check(await b.ev("document.querySelector('[data-film]').paused"), `${tag} film: paused once scrolled away`);
  check(b.errors.length === 0, `${tag} film: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
  b.close();
}
for (const [name, o] of [["reduced motion", { reduce: true }], ["Save-Data", { saveData: true }]]) {
  const { b, videos } = await page("?opening=film", o);
  await sleep(1500);
  const r = await b.ev(`(() => { const v = document.querySelector('[data-film]'); return { poster: !!v?.getAttribute('poster'), src: v?.currentSrc ?? '' }; })()`);
  check(r.poster && !r.src && videos.length === 0, `${tag} film, ${name}: the poster only, no video asked for (${videos.length})`);
  b.close();
}

// the wall
{
  const { b } = await page("?opening=wall");
  const r = await b.ev(`(() => { const w = document.querySelector('[data-wall]'); const tiles = [...w.querySelectorAll('[data-wall-tile]')]; const rows = [...w.querySelectorAll('.cat-wall-row')].filter((e) => e.checkVisibility()); return { pic: getComputedStyle(document.querySelector('.cat-hero-pic')).visibility, tiles: tiles.length, hrefs: tiles.every((a) => /\\/produit\\/[a-z0-9-]+$/.test(a.getAttribute('href'))), named: tiles.every((a) => a.getAttribute('aria-label')), rows: rows.length, moving: rows.every((e) => getComputedStyle(e).animationName === 'wall-drift'), copies: [...w.querySelectorAll('.cat-wall-track[aria-hidden="true"]')].every((t) => t.inert) }; })()`);
  check(r.pic === "hidden" && r.tiles >= 18 && r.hrefs && r.named, `${tag} wall: ${r.tiles} named photos, each a link to its piece`);
  check(r.rows === (+W <= 760 ? 2 : 3) && r.moving, `${tag} wall: ${r.rows} rows drifting`);
  check(r.copies, `${tag} wall: the loop's copies are hidden from screen readers and the keyboard`);
  { const hit = await b.ev(onTop); check(hit === "", `${tag} wall: the title is drawn over the photos, not under them${hit ? ` (${hit})` : ""}`); }
  // by keyboard: the first tile takes the focus and the drift waits
  await b.ev("document.querySelector('[data-wall-tile]').focus(); true");
  await sleep(200);
  const k = await b.ev(`({ focused: document.activeElement?.hasAttribute('data-wall-tile'), paused: getComputedStyle(document.querySelector('.cat-wall-row')).animationPlayState })`);
  check(k.focused && k.paused === "paused", `${tag} wall: a tile takes the keyboard's focus, and the drift waits (${k.paused})`);
  const href = await b.ev("document.activeElement.getAttribute('href')");
  await b.key("Enter");
  await sleep(2500);
  check((await b.ev("location.pathname")) === href, `${tag} wall: Enter opens the piece (${href})`);
  check(b.errors.length === 0, `${tag} wall: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
  b.close();
}
{
  const { b } = await page("?opening=wall", { reduce: true });
  check((await b.ev("getComputedStyle(document.querySelector('.cat-wall-row')).animationName")) === "none", `${tag} wall, reduced motion: still`);
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} wall: no sideways scroll`);
  b.close();
}
process.exit(done() ? 1 : 0);
