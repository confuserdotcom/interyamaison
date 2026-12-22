// Asks the live site for every photo size real visitors get, so none of them waits for Vercel to
// resize it (CON-379, docs/perf/2026-12-21-con-379.md). It opens each French page of the sitemap
// in Chrome as a phone and as a desktop, scrolls to the bottom so lazy photos load, and counts
// Vercel's answer for each /_next/image: HIT (ready), MISS (resized now, by us, not a visitor),
// STALE. English pages show the same photos at the same sizes, so they are not opened.
//   node scripts/perf/warm-images.mjs https://interyamaison.vercel.app [path-filter]
// Exits 1 when a photo fails (402 = the plan's monthly transformations are used up; 5xx).
// Cost: a HIT is a cache read, never a transformation; only new or expired sizes cost one.
import { open, sleep } from "../e2e/browser.mjs";

const [site = "https://interyamaison.vercel.app", only = ""] = process.argv.slice(2);
const xml = await (await fetch(`${site}/sitemap.xml`)).text();
// the 3D studio draws its photos in WebGL, not through next/image
const pages = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
  .filter((p) => (p === "/fr" || p.startsWith("/fr/")) && !p.startsWith("/fr/configurateur") && p.includes(only));
// the screens that ask for different sizes: a Galaxy A and an iPhone, a laptop and a sharp desktop
const screens = [
  { name: "galaxy-a", w: 412, h: 915, dpr: 2.625, mobile: true },
  { name: "iphone", w: 390, h: 844, dpr: 3, mobile: true },
  { name: "laptop", w: 1440, h: 900, dpr: 1, mobile: false },
  { name: "retina", w: 1440, h: 900, dpr: 2, mobile: false },
];

const seen = new Map(); // image address -> last answer
const failed = [];
for (const s of screens) {
  const b = await open(s.w, s.h, { noWebgl: true });
  await b.send("Network.enable");
  await b.send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: s.dpr, mobile: s.mobile });
  b.on("Network.responseReceived", ({ response: r }) => {
    if (!r.url.includes("/_next/image")) return;
    const h = Object.fromEntries(Object.entries(r.headers).map(([k, v]) => [k.toLowerCase(), v]));
    const cache = h["x-vercel-cache"] ?? (r.fromDiskCache ? "DISK" : "?");
    if (r.status >= 400) failed.push(`${r.status} ${r.url}`);
    if (!seen.has(r.url) || cache === "MISS") seen.set(r.url, { cache, status: r.status, screen: s.name });
  });
  for (const p of pages) {
    await b.go(`${site}${p}`, { wait: 1500 });
    // down the page in screen-sized steps, so every lazy photo enters the view once
    await b.ev(`(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 250)); } return true; })()`);
    await sleep(800);
  }
  b.close();
  const mine = [...seen.values()].filter((v) => v.screen === s.name);
  console.log(`${s.name}: ${pages.length} pages, ${mine.length} new photo sizes seen`);
}

const by = {};
for (const v of seen.values()) by[v.cache] = (by[v.cache] ?? 0) + 1;
console.log(`${seen.size} photo sizes: ${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(", ")}`);
if (failed.length) {
  for (const f of [...new Set(failed)].slice(0, 20)) console.error(f);
  console.error(`${failed.length} photo request(s) failed${failed.some((f) => f.startsWith("402")) ? ": 402 means the monthly image transformations are used up (Vercel, Usage)" : ""}`);
  process.exit(1);
}
