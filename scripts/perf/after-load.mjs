#!/usr/bin/env node
// What a public page downloads in its first seconds, by cause, and when the photos on the first screen
// are in (CON-378). The question it answers: on a weak connection, does the background traffic
// (prefetch of other pages, analytics, Sentry) compete with the photos the visitor is looking at?
//
//   npx next build && npx next start -p 3112 &
//   node scripts/perf/after-load.mjs                          # /fr and /fr/catalogue at 390x844, weak 4G and good, as is and Save-Data
//   node scripts/perf/after-load.mjs --base https://interyamaison.vercel.app --nets weak --data as-is
//   node scripts/perf/after-load.mjs --pages /fr/catalogue --size 1440x900 --window 5000 --repeat 5 --json
//
// For each run, in the first --window ms (default 5000) from the navigation:
//   prefetch  requests Next made for pages not open yet (the `Next-Router-Prefetch` header): count and KB
//   js css img font doc analytics sentry other: KB by kind (transfer size, as the network carried it)
//   photos    ms until every photo in the first screen has arrived (Resource Timing responseEnd), up to 20 s
//   conn      what navigator.connection told the page (effectiveType, downlink, saveData)
// Each run is a fresh browser with an empty cache; each line is the median of --repeat runs (default 3).
//
// Networks: "weak" is Lighthouse's slow 4G (150 ms, 1.6 Mbps down, 750 kbps up) on a 4x slower CPU,
// a mid-range Galaxy A on a crowded Moroccan cell; "good" is no throttling. Save-Data is what a phone with
// data saver on sends: navigator.connection.saveData is true. --unpinned leaves navigator.connection as
// headless Chrome has it (then save-data runs are the same as as-is ones).

import { open, sleep } from "../e2e/browser.mjs";

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i === -1 ? d : args[i + 1]; };
const base = flag("--base", "http://localhost:3112").replace(/\/$/, "");
const pages = flag("--pages", "/fr,/fr/catalogue").split(",");
const [w, h] = flag("--size", "390x844").split("x").map(Number);
const nets = flag("--nets", "weak,good").split(",");
const datas = flag("--data", "as-is,save-data").split(",");
const windowMs = Number(flag("--window", "5000"));
const json = args.includes("--json");
const unpinned = args.includes("--unpinned");
const repeat = Number(flag("--repeat", "3"));

const NETS = {
  weak: { cpu: 4, net: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 } },
  good: { cpu: 1, net: null },
};
// navigator.connection is pinned, so a run never depends on what headless Chrome happens to estimate
// (it reports about 1.5 Mbps throttled or not). "weak" is pinned under 1 Mbps, a line the site treats
// as weak (lib/prefetchPolicy.ts); the throttle is still 1.6 Mbps, so the bytes are what such a phone sees.
const CONN = { weak: { effectiveType: "4g", downlink: 0.9, rtt: 150 }, good: { effectiveType: "4g", downlink: 10, rtt: 50 } };
const pinConnection = (c) => `(() => {
  const fake = { ...${JSON.stringify(c)}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(Navigator.prototype, "connection", { configurable: true, get: () => fake });
})()`;

function kind(r) {
  const u = r.url;
  if (r.prefetch) return "prefetch";
  if (/\/_vercel\/(insights|speed-insights)|vitals\.vercel/.test(u)) return "analytics";
  if (/sentry|ingest\./.test(u)) return "sentry";
  if (r.type === "Document") return "doc";
  if (r.type === "Image" || /\/_next\/image/.test(u)) return "img";
  if (r.type === "Script") return "js";
  if (r.type === "Stylesheet") return "css";
  if (r.type === "Font") return "font";
  return "other";
}

async function run(page, netName, data) {
  const b = await open(w, h);
  const reqs = new Map();
  let t0 = 0;
  b.on("Network.requestWillBeSent", (p) => {
    if (!t0 && p.type === "Document") t0 = p.timestamp;
    const hdr = Object.fromEntries(Object.entries(p.request.headers).map(([k, v]) => [k.toLowerCase(), v]));
    reqs.set(p.requestId, { url: p.request.url, type: p.type, at: p.timestamp, prefetch: hdr["next-router-prefetch"] === "1", bytes: 0 });
  });
  b.on("Network.loadingFinished", (p) => { const r = reqs.get(p.requestId); if (r) { r.bytes = p.encodedDataLength; r.done = p.timestamp; } });
  await b.send("Network.enable");
  await b.send("Network.setCacheDisabled", { cacheDisabled: true });
  const { cpu, net } = NETS[netName];
  if (net) await b.send("Network.emulateNetworkConditions", net);
  if (cpu > 1) await b.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  if (!unpinned) await b.init(pinConnection({ ...CONN[netName], saveData: data === "save-data" }));
  await b.send("Page.navigate", { url: base + page });
  // photos: every <img> that touches the first screen, loaded, and when its bytes finished
  const photosJs = `(() => {
    const imgs = [...document.querySelectorAll("img")].filter((i) => { const r = i.getBoundingClientRect(); return r.width > 40 && r.height > 40 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0; });
    if (!imgs.length || imgs.some((i) => !i.complete || !i.naturalWidth)) return null;
    let end = 0;
    for (const i of imgs) { const e = performance.getEntriesByName(new URL(i.currentSrc || i.src, location.href).href)[0]; if (e) end = Math.max(end, e.responseEnd); }
    return Math.round(end);
  })()`;
  let photos = null;
  const start = Date.now();
  while (Date.now() - start < 20000) {
    photos = await b.ev(photosJs).catch(() => null);
    if (photos !== null && Date.now() - start > windowMs) break;
    await sleep(250);
  }
  if (Date.now() - start < windowMs) await sleep(windowMs - (Date.now() - start));
  const conn = await b.ev(`(() => { const c = navigator.connection; return c ? { type: c.effectiveType, down: c.downlink, save: c.saveData } : null })()`);
  b.close();
  const row = { page, net: netName, data, size: `${w}x${h}`, prefetchN: 0, photos, conn, kb: {} };
  for (const r of reqs.values()) {
    if (!r.done || (r.done - t0) * 1000 > windowMs) continue;
    const k = kind(r);
    if (k === "prefetch") row.prefetchN++;
    row.kb[k] = (row.kb[k] ?? 0) + r.bytes / 1024;
  }
  for (const k of Object.keys(row.kb)) row.kb[k] = Math.round(row.kb[k] * 10) / 10;
  row.total = Math.round(Object.values(row.kb).reduce((a, n) => a + n, 0));
  return row;
}

// headless runs vary (a photo can take 500 or 900 ms on the same build): each line is the median of --repeat runs
const median = (a) => { const s = a.filter((n) => n !== null).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const rows = [];
for (const page of pages) for (const net of nets) for (const data of datas) {
  const runs = [];
  for (let i = 0; i < repeat; i++) runs.push(await run(page, net, data));
  const kinds = new Set(runs.flatMap((r) => Object.keys(r.kb)));
  rows.push({ ...runs[0], runs: repeat, prefetchN: median(runs.map((r) => r.prefetchN)), photos: median(runs.map((r) => r.photos)),
    total: median(runs.map((r) => r.total)), kb: Object.fromEntries([...kinds].map((k) => [k, median(runs.map((r) => r.kb[k] ?? 0))])) });
}
if (json) console.log(JSON.stringify(rows, null, 2));
else {
  const KINDS = ["doc", "js", "css", "img", "font", "prefetch", "analytics", "sentry", "other"];
  console.log(`first ${windowMs} ms, KB transferred, ${base}`);
  console.log(["page", "net", "data", "prefetch n", ...KINDS, "total", "photos ms", "conn"].join(" | "));
  for (const r of rows) console.log([r.page, r.net, r.data, r.prefetchN, ...KINDS.map((k) => r.kb[k] ?? 0), r.total, r.photos ?? "n/a", r.conn ? `${r.conn.type} ${r.conn.down} save=${r.conn.save}` : "none"].join(" | "));
}
