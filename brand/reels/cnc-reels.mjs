// Renders one 1080x1920 reel per shape into frames-<shape>/ (run from a scratch folder):
//   node <site>/brand/reels/cnc-reels.mjs
// then encode each: ffmpeg -framerate 30 -i frames-arch/f%04d.png -c:v libx264 -pix_fmt yuv420p -crf 20 out.mp4
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { open } from "../../scripts/e2e/browser.mjs";
const paths = JSON.parse(execFileSync("node", [new URL("./cnc-paths.ts", import.meta.url).pathname], { encoding: "utf8" }));
const logo = "data:image/svg+xml;base64," + readFileSync(new URL("../svg/interya-horizontal-gold.svg", import.meta.url)).toString("base64");
const NAMES = { arch: "L’arche", pebble: "Le galet", sun: "Le soleil", oval: "L’ovale" };
const FPS = 30, LEN = 8;
const b = await open(1080, 1920);
for (const [k, d] of Object.entries(paths)) {
  const dir = `frames-${k}`; mkdirSync(dir, { recursive: true });
  writeFileSync(`${k}.html`, readFileSync(new URL("./cnc-reel.tpl.html", import.meta.url), "utf8").replace("{{LOGO}}", logo).replace("{{PATH}}", JSON.stringify(d)).replace("{{NAME}}", JSON.stringify(NAMES[k])));
  await b.go("file://" + process.cwd() + `/${k}.html`);
  await b.ev("document.fonts.ready.then(()=>1)");
  for (let f = 0; f < FPS * LEN; f++) {
    await b.ev(`render(${f / FPS})`);
    const s = await b.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${dir}/f${String(f).padStart(4, "0")}.png`, Buffer.from(s.data, "base64"));
  }
  console.log(k, "frames done", b.errors.length ? b.errors : "");
}
b.close();
