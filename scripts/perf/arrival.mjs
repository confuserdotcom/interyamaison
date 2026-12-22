#!/usr/bin/env node
// The arrival film: clicks a link into a page, films it, and says when each part of the new page
// became final. "Not smooth" becomes numbers that can be fixed and kept fixed (CON-363).
//
//   node scripts/perf/arrival.mjs                                   # http://localhost:3112, 1440 and 390, as is and 4× CPU on 4G
//   node scripts/perf/arrival.mjs --base https://interyamaison.vercel.app
//   node scripts/perf/arrival.mjs --sizes 390x844 --modes slow --routes catalogue --out /tmp/film
//   node scripts/perf/arrival.mjs --sizes 390x844 --modes weak --intent touch   (slow 4G, 1.6 Mbps: links prefetch on intent only, CON-378)
//   node scripts/perf/arrival.mjs --routes far --intent touch   (a touch held 90 ms before the click; hover: a mouse resting 250 ms)
//
// For each route it reports, in ms from the click:
//   url     the address changed
//   ready   whether the main photo is already loaded when the fade starts (else the fade shows an empty banner)
//   fade    the page fade (view transition) is over: before it, nothing of the new page is final
//   photo   the largest photo in view is loaded, fully opaque and no longer animating
//   cards   the first row of product photos, the same way (n/a when the page has no cards)
//   title   the main heading is opaque and no longer animating
//   label   the small label and the neon line around the heading, the same way
//   cls     layout shift during the arrival
//   steps   visual steps the visitor sees: the moments above, merged when within 60 ms of each other
// and saves the frames and a contact sheet (needs ffmpeg) under --out.
//
// Headless Chrome paints on the CPU, so these are not phone frame rates; the times are what to compare
// before and after a change. Real phones are the acceptance check (see the issue).

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { open, sleep } from "../e2e/browser.mjs";

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(name); return i === -1 ? d : args[i + 1]; };
const base = flag("--base", "http://localhost:3112").replace(/\/$/, "");
const sizes = flag("--sizes", "1440x900,390x844").split(",").map((s) => s.split("x").map(Number));
const modes = flag("--modes", "fast,slow").split(",");
const pick = flag("--routes", "catalogue,category,product").split(",");
const out = flag("--out", join(process.cwd(), "scripts/perf/out/arrival"));
const json = args.includes("--json");
// what comes before the click, as a visitor does it (CON-366): none, a touch held 90 ms, or a mouse resting 250 ms
const intent = flag("--intent", "none");
const LEAD = { none: null, touch: { type: "touch", ms: 90 }, hover: { type: "mouse", ms: 250 } }[intent];
if (LEAD === undefined) throw new Error(`--intent: none, touch or hover, not ${intent}`);

// where the click starts, and how to find the link; the link is clicked like a visitor would
const ROUTES = {
  catalogue: { from: "/fr/atelier", link: `[...document.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/fr/catalogue")` },
  category: { from: "/fr", link: `[...document.querySelectorAll("a")].find((a) => /^\\/fr\\/catalogue\\/[a-z-]+$/.test(a.getAttribute("href") ?? ""))` },
  product: { from: "/fr/catalogue", link: `document.querySelector("a.pcard")` },
  // the last card, scrolled to just before the click: Next has had no time to prefetch its page
  far: { from: "/fr/catalogue", link: `[...document.querySelectorAll("a.pcard")].at(-1)` },
};
// 4G as Lighthouse models it, and a mid-range phone's CPU
const MODES = {
  fast: { cpu: 1, net: null },
  slow: { cpu: 4, net: { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 } },
  // Lighthouse's slow 4G (CON-378): a crowded cell, where the site prefetches only on intent. Not in the default run.
  weak: { cpu: 4, net: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 } },
};

// runs in the page before the click; one rAF loop, stopped by its own token (a second run ends the first)
const PROBE = `(() => {
  const tok = {}; window.__arrTok = tok;
  const from = location.pathname, t0 = performance.now(), m = {}; let cls = 0;
  window.__arr = { m, get cls() { return cls; } };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) cls += e.value; }).observe({ type: "layout-shift" });
  const mark = (k) => { if (!(k in m)) m[k] = Math.round(performance.now() - t0); };
  const opaque = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden") return 0; o *= +s.opacity; } return o > 0.99; };
  const still = (el) => el.getAnimations({ subtree: true }).every((a) => a.playState !== "running") && (el.closest("[data-reveal]") ? el.closest("[data-reveal]").getAnimations().every((a) => a.playState !== "running") : true);
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 40 && r.height > 40 && r.bottom > 0 && r.top < innerHeight; };
  const done = (img) => img.complete && img.naturalWidth > 0 && opaque(img) && still(img);
  const fading = () => document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith("::view-transition") && a.playState === "running");
  const tick = () => {
    if (window.__arrTok !== tok) return;
    if (location.pathname !== from) {
      mark("url");
      if (fading() && !("start" in m)) {
        mark("start");
        // is the new page's main photo already there when the fade starts? (CON-364)
        const big = [...document.querySelectorAll("main img")].filter(inView).sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
        m.ready = !!(big && big.complete && big.naturalWidth > 0);
      }
      if (!fading()) mark("fade");
      if ("fade" in m) {
        const imgs = [...document.querySelectorAll("main img")].filter(inView);
        const area = (i) => { const r = i.getBoundingClientRect(); return r.width * r.height; };
        const hero = imgs.sort((a, b) => area(b) - area(a))[0];
        if (hero && done(hero)) mark("photo");
        const cards = [...document.querySelectorAll("main .pcard-img > .pic:not(.pcard-b) img")].filter(inView);
        if (!cards.length) { if (performance.now() - t0 > 3000) m.cards ??= null; }
        else { const top = Math.min(...cards.map((c) => Math.round(c.getBoundingClientRect().top))); const row = cards.filter((c) => Math.abs(c.getBoundingClientRect().top - top) < 8); if (row.every(done)) mark("cards"); }
        const h1 = document.querySelector("main h1");
        if (h1 && opaque(h1) && still(h1)) mark("title");
        // the small label and the neon line around the heading (components/site/Title.tsx)
        const block = h1?.closest("[data-reveal]");
        const bits = block ? [...block.querySelectorAll(":scope > .tag, :scope > .neon-line")] : [];
        if (block && bits.every((e) => opaque(e) && e.getAnimations().every((a) => a.playState !== "running")) && still(block)) mark("label");
      }
    }
    if (performance.now() - t0 < 6000) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

const steps = (m) => {
  const ts = [m.fade, m.photo, m.cards, m.title, m.label].filter((t) => typeof t === "number").sort((a, b) => a - b);
  return ts.reduce((n, t, i) => n + (i === 0 || t - ts[i - 1] > 60 ? 1 : 0), 0);
};

const rows = [];
for (const [w, h] of sizes) {
  for (const mode of modes) {
    for (const name of pick) {
      const r = ROUTES[name], md = MODES[mode];
      const b = await open(w, h);
      try {
        await b.send("Network.enable");
        if (md.net) await b.send("Network.emulateNetworkConditions", md.net);
        await b.send("Emulation.setCPUThrottlingRate", { rate: md.cpu });
        await b.go(base + r.from, { wait: md.cpu > 1 ? 9000 : 5000 });
        const frames = [];
        b.on("Page.screencastFrame", (p) => { frames.push({ t: p.metadata.timestamp, d: p.data }); b.send("Page.screencastFrameAck", { sessionId: p.sessionId }); });
        await b.send("Page.startScreencast", { format: "jpeg", quality: 55, everyNthFrame: 1 });
        await sleep(300);
        await b.ev(PROBE);
        const t0 = Date.now() / 1000;
        const found = await b.ev(`(async () => {
          const a = ${r.link};
          if (!a) return false;
          a.scrollIntoView({ block: "center" });
          ${LEAD ? `a.dispatchEvent(new PointerEvent(${LEAD.type === "touch" ? '"pointerdown"' : '"pointerover"'}, { bubbles: true, pointerType: "${LEAD.type}" }));
          await new Promise((r) => setTimeout(r, ${LEAD.ms}));` : ""}
          a.click();
          return true;
        })()`);
        if (!found) throw new Error(`${name}: no link to click on ${r.from}`);
        await sleep(md.cpu > 1 ? 6000 : 4000);
        await b.send("Page.stopScreencast");
        const m = await b.ev("({ ...window.__arr.m, cls: Math.round(window.__arr.cls * 1000) / 1000, to: location.pathname })");
        const row = { route: `${r.from} → ${m.to}`, size: `${w}x${h}`, mode, url: m.url ?? null, ready: m.ready ?? null, fade: m.fade ?? null, photo: m.photo ?? null, cards: m.cards ?? null, title: m.title ?? null, label: m.label ?? null, cls: m.cls, steps: steps(m) };
        rows.push(row);
        const dir = join(out, `${name}-${w}-${mode}`);
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        frames.forEach((f) => writeFileSync(join(dir, `${String(Math.max(0, Math.round((f.t - t0) * 1000))).padStart(5, "0")}ms.jpg`), Buffer.from(f.d, "base64")));
        const tile = w > 800 ? "6x5" : "10x3";
        spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-pattern_type", "glob", "-i", join(dir, "*ms.jpg"), "-frames:v", "1", "-vf", `scale=${w > 800 ? 320 : 160}:-1,tile=${tile}`, join(dir, "sheet.jpg")]);
        if (!json) console.log(`${row.size} ${mode.padEnd(4)} ${row.route.padEnd(34)} url ${row.url} · photo at fade start ${row.ready ? "yes" : "no"} · fade ${row.fade} · photo ${row.photo} · cards ${row.cards ?? "n/a"} · title ${row.title} · label ${row.label} · cls ${row.cls} · steps ${row.steps}`);
      } finally {
        b.close();
      }
    }
  }
}
if (json) console.log(JSON.stringify(rows, null, 2));
writeFileSync(join(out, "arrival.json"), JSON.stringify({ base, at: new Date().toISOString(), rows }, null, 2));
process.exit(0);
