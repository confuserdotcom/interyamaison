// What a first visit to the 3D studio costs on a phone (CON-355): bytes and time until the first
// frame, until the room's furniture set shows, and what keeps downloading afterwards.
// A mid-range phone: 390×844, touch, CPU slowed 4×, a 4G line (Lighthouse's mobile preset:
// 150 ms, 1.6 Mbit/s down). Each run is a fresh browser: nothing cached.
// Headless Chrome draws on a software GPU, so it lands on the lowest quality step by itself;
// `--tier 1` pins the step a Galaxy A25/A35 starts on (lib/deviceTier.ts).
// Needs a running production build: npx next build && npx next start -p 3112, then
//   node scripts/perf/studio-load.mjs http://localhost:3112 --tier 1 --runs 3
//   node scripts/perf/studio-load.mjs http://localhost:3112 --tier 0 --room bedroom
import { open, sleep } from "../e2e/browser.mjs";

const args = process.argv.slice(2);
const base = args.find((a) => /^https?:/.test(a)) ?? "http://localhost:3112";
const opt = (name, d) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : d; };
const tier = opt("tier", null), room = opt("room", "living"), runs = Number(opt("runs", 1)), after = Number(opt("after", 20000));
const fast = args.includes("--fast");

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const rows = [];
for (let r = 0; r < runs; r++) {
  const b = await open(390, 844);
  await b.send("Network.enable");
  await b.send("Network.setCacheDisabled", { cacheDisabled: true });
  await b.send("Network.emulateNetworkConditions", fast
    ? { offline: false, latency: 40, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 }
    : { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await b.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await b.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" });
  if (tier !== null) await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__studioTier = ${Number(tier)};` });

  const sizes = new Map(), urls = new Map(), done = [];
  b.on("Network.requestWillBeSent", (p) => urls.set(p.requestId, p.request.url));
  b.on("Network.loadingFinished", (p) => { sizes.set(p.requestId, p.encodedDataLength); done.push({ t: Date.now(), id: p.requestId }); });
  const total = () => [...sizes.values()].reduce((a, n) => a + n, 0);
  const byKind = () => {
    const k = { js: 0, set: 0, hdr: 0, tex: 0, other: 0 };
    for (const [id, n] of sizes) {
      const u = urls.get(id) ?? "";
      if (/\.js(\?|$)/.test(u)) k.js += n;
      else if (/\.glb(\?|$)/.test(u)) k.set += n;
      else if (/\.hdr(\?|$)/.test(u)) k.hdr += n;
      else if (/\.(webp|jpg|png|ktx2)(\?|$)/.test(u)) k.tex += n;
      else k.other += n;
    }
    return k;
  };

  const t0 = Date.now();
  await b.send("Page.navigate", { url: `${base}/fr/configurateur?r=${room}&fresh=1` });
  let firstFrame = null, setShown = null, atFrame = null, atSet = null;
  while (Date.now() - t0 < 60000 && setShown === null) {
    const d = await b.ev(`(()=>{const d=window.__studioDrawn;return d?{last:d.last,set:d.set}:null})()`).catch(() => null);
    if (d && d.last > 0 && firstFrame === null) { firstFrame = Date.now() - t0; atFrame = total(); }
    if (d?.set) { setShown = Date.now() - t0; atSet = { total: total(), ...byKind() }; }
    await sleep(100);
  }
  await sleep(after);
  const glbs = [...sizes].filter(([id]) => /\.glb(\?|$)/.test(urls.get(id) ?? "")).map(([id, n]) => `${(urls.get(id) ?? "").split("/").pop().split("?")[0].replace(/^(.{24}).+/, "$1…")} ${kb(n)}`);
  const cost = await b.ev(`window.__studioCost && window.__studioCost()`).catch(() => null);
  rows.push({
    run: r + 1,
    "first frame": firstFrame === null ? "never" : `${(firstFrame / 1000).toFixed(1)} s`,
    "bytes to frame": atFrame === null ? "-" : kb(atFrame),
    "set shown": setShown === null ? "never" : `${(setShown / 1000).toFixed(1)} s`,
    "bytes to set": atSet ? kb(atSet.total) : "-",
    "js/set/hdr/tex at set": atSet ? `${kb(atSet.js)} / ${kb(atSet.set)} / ${kb(atSet.hdr)} / ${kb(atSet.tex)}` : "-",
    [`total after +${after / 1000} s`]: kb(total()),
    tier: cost?.tier ?? "?",
    sets: glbs.join(", "),
  });
  if (b.errors.length) console.error(`run ${r + 1} errors: ${b.errors.slice(0, 3).join(" | ")}`);
  b.close();
}
console.table(rows);
process.exit(0);
