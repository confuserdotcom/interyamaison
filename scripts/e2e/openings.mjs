// The catalogue's opening (CON-368, CON-369), against a running build:
//   node scripts/e2e/openings.mjs http://localhost:3112 390 844 fr
// The film is the main catalogue's default (owner, 2026-12-22): its first frame is the page's main
// photo (LCP), the video comes after load, plays over it and fades in once playing, pauses off
// screen, and is never asked for under reduced motion or Save-Data. The old switch links
// (?opening=film, ?opening=wall) show the same page. A category opened from its address has the same
// film, or its own picture over it (every family but mirrors), and picking categories one after the other
// keeps the very same video: not restarted, not downloaded again, through its loop as well (CON-425).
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

// the film, the same page behind an old switch link, and a category opened from its address
for (const q of ["", "?opening=wall", "/miroirs"]) {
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
// another family opens on its own picture, laid over the film, which rests unseen until the visitor comes back to it
{
  const { b } = await page("/neons");
  const what = `${tag} own picture (/neons)`;
  const r = await b.ev(`(() => { const i = document.querySelector('.cat-own img'), v = document.querySelector('[data-film]'); return { src: i?.currentSrc ?? "", drawn: !!i?.naturalWidth, lcp: window.__lcp, paused: v.paused, tall: Math.round(document.querySelector('.cat-hero').getBoundingClientRect().height), h: innerHeight }; })()`);
  check(/neon-salam/.test(r.src) && r.drawn, `${what}: its picture is drawn (${r.src.slice(-60)})`);
  check(r.paused, `${what}: the film under it rests`);
  check(r.tall <= 330, `${what}: the opening leaves the screen to the pieces (${r.tall} of ${r.h} px)`);
  { const hit = await b.ev(onTop); check(hit === "", `${what}: the title is drawn over it${hit ? ` (${hit})` : ""}`); }
  b.close();
}
// picking categories: the same video element plays on (CON-425)
{
  const { b, videos } = await page("");
  const what = `${tag} categories`;
  await b.wait("document.querySelector('[data-film]')?.hasAttribute('data-playing')", 10000);
  // its fade-in, over 0.7 s, longer on a slow runner: watched from when it is fully shown, not after a fixed time
  await b.wait("getComputedStyle(document.querySelector('[data-film]')).opacity === '1'", 10000);
  // watched on every frame: is it the first video, still there, playing and fully shown, and did its
  // time ever go back other than from its last half second to its first (the loop)?
  await b.ev(`(() => {
    const v = document.querySelector('[data-film]');
    const w = window.__watch = { v, frames: 0, bad: [], loops: 0, reloads: 0, fades: 0, last: v.currentTime, box: '' };
    const box = () => { const r = v.getBoundingClientRect(), o = document.querySelector('.cat-opening').getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width, r.height].map(Math.round).join(','); };
    w.box = box();
    for (const e of ['emptied', 'loadstart', 'ended']) v.addEventListener(e, () => { w.reloads++; w.bad.push(e); });
    const start = document.startViewTransition?.bind(document);
    if (start) document.startViewTransition = (...a) => { w.fades++; return start(...a); };
    const say = (x) => { if (w.bad.length < 8) w.bad.push(x + ' at ' + location.pathname); };
    // it rests under a family's own picture, and has a second to start again on leaving it
    let away = -1e9;
    const step = () => {
      if (document.querySelector('.cat-own') || /catalogue\\/(neons|bois)/.test(location.pathname)) away = performance.now();
      const now = v.currentTime;
      if (now < w.last) { if (w.last > v.duration - 0.5 && now < 0.5) w.loops++; else say('time went from ' + w.last.toFixed(2) + ' to ' + now.toFixed(2)); }
      w.last = now; w.frames++;
      if (!v.isConnected || document.querySelector('[data-film]') !== v || document.querySelectorAll('[data-film]').length !== 1) say('another video');
      if (v.paused && performance.now() - away > 1500) say('paused');
      if (box() !== w.box) say('moved or resized from ' + w.box + ' to ' + box());
      if (getComputedStyle(v).opacity !== '1') say('not fully shown');
      requestAnimationFrame(step);
    };
    step();
    return true;
  })()`);
  const seen = [];
    for (const to of ["/miroirs", "/neons", "/bois", "", "/miroirs", ""]) {
    const path = `/${lang}/catalogue${to}`;
    await b.ev(`document.querySelector('.cat-tabs a[href="${path}"]').click(); true`);
    const there = await b.wait(`location.pathname === ${JSON.stringify(path)} && document.querySelector('.cat-tabs a[aria-current]')?.getAttribute('href') === ${JSON.stringify(path)}`, 10000);
    await sleep(600);
    const r = await b.ev(`({ h1: document.querySelector('.cat-hero h1').innerText.trim(), n: document.querySelectorAll('.cat-hero h1').length, title: document.title, desc: document.querySelector('meta[name=description]')?.content, canonical: document.querySelector('link[rel=canonical]')?.href ?? '', other: document.querySelector('.site-header-end .lang a:not([aria-current])')?.getAttribute('href') })`);
    seen.push({ to, ...r });
    check(there && r.n === 1 && r.canonical.endsWith(path), `${what}: ${path} opens, with its own address for search engines (${r.canonical})`);
    check(r.other === `/${lang === "fr" ? "en" : "fr"}/catalogue${to}`, `${what}: the language switch follows to the same category (${r.other})`);
    const hit = await b.ev(onTop); check(hit === "", `${what}: ${r.h1}: the title is drawn over the film${hit ? ` (${hit})` : ""}`);
  }
  const four = seen.slice(0, 4);
  for (const k of ["h1", "title", "desc"]) check(four.every((x) => x[k]) && new Set(four.map((x) => x[k])).size === 4, `${what}: each has its own ${k} (${four.map((x) => String(x[k]).slice(0, 30)).join(" | ")})`);
  // long enough to pass the end of the 8 s film at least once
  await b.wait("window.__watch.loops >= 1", 10000);
  const w = await b.ev("(({ v, ...w }) => ({ ...w, now: v.currentTime, dur: v.duration }))(window.__watch)");
  // a busy runner draws under 10 frames a second (51 in 5.4 s): 30 are enough to have watched every pick
  check(w.bad.length === 0 && w.frames > 30, `${what}: one video plays on through ${seen.length} picks, never restarted, hidden or resized, resting only under a family's own picture (${w.frames} frames${w.bad.length ? `: ${w.bad.join(", ")}` : ""})`);
  check(w.loops >= 1, `${what}: its time carries on, through the loop too (${w.loops})`);
  check(w.fades === 0, `${what}: no page fade over the film (${w.fades})`);
  check(videos.length === 1, `${what}: the video is downloaded once (${videos.length})`);
  check(b.errors.length === 0, `${what}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
  b.close();
}

process.exit(done() ? 1 : 0);
