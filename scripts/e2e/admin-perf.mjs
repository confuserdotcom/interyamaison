// Perf baseline per admin route: compressed JS bytes and LCP, cold cache per route, 4x CPU slowdown.
import { readFileSync } from "node:fs";
const WT = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const { open, sleep } = await import(`${WT}/scripts/e2e/browser.mjs`);
const { freshCode } = await import(`${WT}/scripts/e2e/login.mjs`);
const [base, w, h] = [process.argv[2], +process.argv[3], +process.argv[4]];
const root = JSON.parse(readFileSync(`${WT}/scripts/db/.dev-root.json`, "utf8"));
const ROUTES = ["/admin", "/admin/dashboard", "/admin/orders", "/admin/requests", "/admin/quotes", "/admin/production", "/admin/deliveries",
  "/admin/stock", "/admin/clients", "/admin/orders?f=source:site", "/admin/settings", "/admin/orders/C-2026-0445"];

const b = await open(w, h);
// wait for a fresh 30 s window so the code isn't a replay of a recent one
await sleep(((30 - (Math.floor(Date.now() / 1000) % 30)) % 30) * 1000 + 1500);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', root.email);
await b.fill('input[name="password"]', root.password);
await b.click("[data-login]");
await b.wait("location.pathname !== '/admin/login'");
if ((await b.url()).startsWith("/admin/mfa")) {
  await b.fill('input[name="code"]', await freshCode(root.totpSecret));
  await b.click("[data-verify]");
  await b.wait("!location.pathname.startsWith('/admin/mfa')");
}
if ((await b.url()).startsWith("/admin/mfa")) throw new Error("mfa failed");
await b.send("Network.enable");
await b.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const rows = [];
for (const r of ROUTES) {
  await b.send("Network.clearBrowserCache");
  await b.go(`${base}${r}`);
  await sleep(1500);
  const m = await b.ev(`new Promise((res) => {
    let lcp = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    setTimeout(() => {
      const js = performance.getEntriesByType('resource').filter((e) => e.name.includes('.js'));
      res({ path: location.pathname, lcp: Math.round(lcp), jsKB: Math.round(js.reduce((s, e) => s + (e.encodedBodySize || 0), 0) / 1024), files: js.length,
        ttfb: Math.round(performance.getEntriesByType('navigation')[0]?.responseStart || 0) });
    }, 300);
  })`);
  rows.push({ asked: r, ...m });
}
for (const x of rows) console.log([x.asked.padEnd(28), `js ${String(x.jsKB).padStart(4)} KB (${x.files})`, `lcp ${x.lcp} ms`, `ttfb ${x.ttfb} ms`, x.path !== x.asked ? `-> ${x.path}` : ""].join("  "));
b.close();
process.exit(0);
