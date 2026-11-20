// node scripts/make-admin-icons.mjs  — writes public/admin-icon-{192,512,maskable}.png
import { readFileSync, writeFileSync } from "node:fs";
import { open, sleep } from "./e2e/browser.mjs";
const svg = readFileSync(new URL("../app/icon.svg", import.meta.url), "utf8");
for (const [name, size, pct] of [["192", 192, 100], ["512", 512, 100], ["maskable", 512, 70]]) {
  const b = await open(size, size);
  const html = `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#F4E6CF;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${pct}%;height:${pct}%">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div></body>`;
  await b.send("Page.navigate", { url: `data:text/html;base64,${Buffer.from(html).toString("base64")}` });
  await sleep(500);
  const r = await b.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(new URL(`../public/admin-icon-${name}.png`, import.meta.url), Buffer.from(r.data, "base64"));
  await b.close?.();
}
