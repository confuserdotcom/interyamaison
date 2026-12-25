// Films the room behind the home page's 3D door (CON-454), one picture per step of the loop, from the real studio.
//   node scripts/studio/door-film.mjs http://localhost:3112 <empty-folder>
// Then: ffmpeg makes public/studio/drone-{wide,tall}-{av1,h264}.mp4 from <folder>/{wide,tall}/%04d.jpg at 24 pictures
// a second, and 0000.jpg becomes public/ambiance/studio-drone{,-tall}.webp (docs/runbooks/assets.md). Take it again
// when ROOM in components/home/StudioDoor.tsx or FILM in lib/door.ts changes.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, sleep } from "../e2e/browser.mjs";

const [base, out] = process.argv.slice(2);
const N = 480; // FILM.seconds x 24
await Promise.all([["wide", 1440, 900, 1], ["tall", 390, 844, 2]].map(async ([cut, w, h, scale]) => {
  const dir = join(out, cut);
  mkdirSync(dir, { recursive: true });
  const b = await open(w, h);
  await b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: false });
  // the full furniture, whatever Chrome thinks of this machine's line
  await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `Object.defineProperty(navigator, "connection", { value: Object.assign(new EventTarget(), { effectiveType: "4g", saveData: false }) })` });
  await b.go(`${base}/fr`, { wait: 1500 });
  await b.ev(`document.querySelector(".s3d-enter").click(); true`);
  if (!(await b.wait(`document.querySelector(".s3d-world").dataset.live === "true"`, 60000))) throw new Error(`${cut}: the studio did not start`);
  if (!(await b.wait(`document.querySelector(".s3d-frame").contentWindow.performance.getEntriesByType("resource").some((r) => r.name.includes("living-riad") && r.name.endsWith(".glb") && r.duration > 0)`, 20000))) throw new Error(`${cut}: the real furniture did not load, only plain shapes`);
  await b.ev(`(() => { const s = document.createElement("style"); s.textContent = ".s3d-leave, .s3d-wait { display: none !important }"; document.head.append(s); return true; })()`);
  await sleep(8000); // the finer furniture arrives, and the camera is home
  await b.ev(`window.__pose = (at) => { const f = document.querySelector(".s3d-frame"), r = f.contentDocument.documentElement, w = f.contentWindow, before = w.__studioDrawn.last; r.dataset.at = at; r.dataset.door = "posed"; return new Promise((ok) => { const t = setInterval(() => { if (w.__studioDrawn.last > before) { clearInterval(t); requestAnimationFrame(() => requestAnimationFrame(() => ok(true))); } }, 4); setTimeout(() => { clearInterval(t); ok(false); }, 2000); }); }; __pose(0)`);
  await sleep(2500); // the view opens to its full width without the panel
  let missed = 0;
  for (let i = 0; i < N; i++) {
    if (!(await b.ev(`__pose(${i / N})`))) missed++;
    const { data } = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 95 });
    writeFileSync(join(dir, `${String(i).padStart(4, "0")}.jpg`), Buffer.from(data, "base64"));
  }
  console.log(`${cut}: ${N} pictures, ${missed} missed`);
  b.close();
}));
process.exit(0);
