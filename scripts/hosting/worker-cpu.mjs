// CPU time per request of the Worker running under `wrangler dev`, read from V8's own profiler.
//   node scripts/hosting/worker-cpu.mjs [base] [inspector port] [requests per path] [quote number]
// Workers count CPU time, not waiting: so every sample of the profile counts, except idle and
// "(program)" (native code outside JavaScript, mostly waiting on the socket), which is shown apart.
import { readFileSync } from "node:fs";
import WebSocket from "ws"; // wrangler refuses Node's own client, which sends no Origin but names itself
import { ownerCookie } from "./session.mjs";

const [base = "http://127.0.0.1:3244", port = "9244", n = "20", quote = ""] = process.argv.slice(2);
const N = Number(n);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = (e) => no(new Error(e.message)); });
let id = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); } };
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Profiler.enable");
await send("Profiler.setSamplingInterval", { interval: 100 });

const cookie = await ownerCookie();
const get = async (path, headers) => {
  const t = performance.now();
  const r = await fetch(base + path, { headers, redirect: "manual" });
  const body = await r.arrayBuffer();
  return { status: r.status, cache: r.headers.get("x-opennext-cache") ?? r.headers.get("x-nextjs-cache") ?? "-", type: r.headers.get("content-type"), bytes: body.byteLength, ms: performance.now() - t };
};
const profile = async (fn) => {
  await send("Profiler.start");
  const out = await fn();
  const { result } = await send("Profiler.stop");
  const p = result.profile, name = new Map(p.nodes.map((x) => [x.id, x.callFrame.functionName]));
  let js = 0, gc = 0, program = 0;
  p.samples.forEach((s, i) => {
    const d = (p.timeDeltas[i + 1] ?? 0) / 1000, f = name.get(s);
    if (f === "(idle)" || f === "(root)") return;
    if (f === "(program)") program += d; else if (f === "(garbage collector)") gc += d; else js += d;
  });
  return { out, cpu: js + gc, gc, program };
};

const admin = { cookie };
// what OpenNext's queue sends when a cached page is out of date (every 5 to 60 minutes a page, on the next visit)
const rebuild = { "x-prerender-revalidate": JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8")).preview.previewModeId, "x-isr": "1" };
const paths = [
  ["home", "/fr"], ["catalogue", "/fr/catalogue"], ["product", "/fr/produit/miroir-rond-led"], ["checkout", "/fr/commande"],
  ["home, rebuilt", "/fr", rebuild], ["catalogue, rebuilt", "/fr/catalogue", rebuild], ["product, rebuilt", "/fr/produit/miroir-rond-led", rebuild], ["checkout, rebuilt", "/fr/commande", rebuild],
  ["checkout, unknown order", "/fr/commande/XX-0000"], ["admin login (no data)", "/admin/login"], ["admin help (no lists)", "/admin/aide", admin],
  ["admin Today", "/admin", admin], ["admin quotes list", "/admin/quotes", admin],
  ...(quote ? [["quote page", `/admin/quotes/${quote}`, admin], ["quote PDF", `/admin/quotes/${quote}/pdf`, admin]] : []),
];
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const f = (x) => x.toFixed(1).padStart(8);
console.log(`${"path".padEnd(26)}status cache     KB  first    p50     p90     max  program  wall p50 (ms)`);
for (const [label, path, headers = {}] of paths) {
  const first = await profile(() => get(path, headers));
  for (let i = 0; i < 5; i++) await get(path, headers);
  const cpu = [], prog = [], wall = []; let last;
  for (let i = 0; i < N; i++) { const r = await profile(() => get(path, headers)); cpu.push(r.cpu); prog.push(r.program); wall.push(r.out.ms); last = r.out; }
  console.log(`${label.padEnd(26)}${last.status}   ${String(last.cache).padEnd(6)}${String(Math.round(last.bytes / 1024)).padStart(5)}${f(first.cpu)}${f(q(cpu, 0.5))}${f(q(cpu, 0.9))}${f(Math.max(...cpu))}${f(q(prog, 0.5))}${f(q(wall, 0.5))}`);
}
const { result: heap } = await send("Runtime.getHeapUsage");
console.log(`JavaScript memory at the end: ${Math.round(heap.usedSize / 1048576)} MB used, ${Math.round((heap.backingStorageSize ?? 0) / 1048576)} MB of buffers (limit 128 MB)`);
ws.close();
