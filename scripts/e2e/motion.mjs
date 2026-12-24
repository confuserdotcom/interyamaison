// Motion and layout rules of the Galerie redesign: reduced motion, hero entrance, no sideways scroll at 320, tap size at 390.
// usage: node scripts/e2e/motion.mjs http://localhost:3112 1440 900
import { open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.error(`✗ ${msg}`); } else console.log(`✓ ${msg}`); };
const PAGES = ["/fr", "/fr/catalogue", "/fr/produit/miroir-organique-laiton", "/fr/creer", "/fr/panier", "/fr/atelier"];

// one browser for everything: a second Chrome in the same run sometimes keeps its window size instead of the requested one
const b = await open(+w, +h);
const size = (width, height) => b.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
const motion = (reduce) => b.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }] });

// 1. reduced motion: the arch photos are fully open, nothing clipped
await motion(true);
for (const p of PAGES.slice(0, 3)) {
  await b.go(base + p);
  await sleep(500);
  const clipped = await b.ev(`[...document.querySelectorAll('[data-reveal]')].filter(e => getComputedStyle(e).clipPath !== 'none').length`);
  ok(clipped === 0, `${p}: reduced motion, no clipped [data-reveal] (${clipped})`);
}
await motion(false);

// 2. normal motion: the hero heading lands in view, its lines settle
await b.go(base + "/fr");
await size(+w, +h);
await sleep(1500);
const inView = await b.ev(`(()=>{const e=document.querySelector('h1').getBoundingClientRect();return e.top>=0&&e.bottom<=innerHeight&&e.left>=0&&e.right<=innerWidth})()`);
ok(inView, "hero h1 sits inside the viewport");
const t = await b.ev(`[...document.querySelectorAll('.enter-line > span')].map(e => getComputedStyle(e).transform)`);
ok(t.length > 0 && t.every((x) => x === "none" || x === "matrix(1, 0, 0, 1, 0, 0)"), `hero lines settled (${t.length} lines)`);

// 3. 320 wide: nothing sticks out
await size(320, 640);
for (const p of PAGES) {
  await b.go(base + p);
  const iw = await b.ev("innerWidth");
  const wide = await b.ev("document.documentElement.scrollWidth > window.innerWidth + 1");
  ok(iw === 320 && !wide, `${p}: no sideways scroll at 320 (viewport ${iw})`);
}

// 4. phone width: every tap target is at least 44px (inline links inside running text excepted)
if (+w <= 600) {
  await size(+w, +h);
  for (const p of PAGES) {
    await b.go(base + p);
    await size(+w, +h);
    const small = await b.ev(`(()=>{const out=[];for(const e of document.querySelectorAll('a, button, input, select, [role=button]')){
      if(e.closest('p, [inert], .sr-only, .skip')||e.matches('input[type=hidden]'))continue;
      // drawn to scale in the wood wall: « Tout ouvrir », full size, does the same (WCAG 2.5.8, equivalent)
      if(e.matches('.ws-front')&&document.querySelector('.cp-openall')?.getBoundingClientRect().height>=44)continue;
      const cs=getComputedStyle(e);if(cs.visibility==='hidden'||cs.display==='none'||+cs.opacity===0)continue;
      const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
      if(e.matches('input')&&e.closest('label')&&e.closest('label').getBoundingClientRect().height>=44)continue;
      if(r.height<43.5||(r.width<43.5&&e.closest('nav, .site-header-end')))out.push(e.tagName.toLowerCase()+'.'+(e.className||'')+' "'+(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,20)+'" '+Math.round(r.width*10)/10+'x'+Math.round(r.height*10)/10)}return out})()`);
    ok(small.length === 0, `${p}: tap targets ≥44${small.length ? ` — ${small.slice(0, 6).join(" | ")}` : ""}`);
  }
}
b.close();
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);
