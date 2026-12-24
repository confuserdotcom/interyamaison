// What still works in the Worker, against a running `wrangler dev`: cache refresh, photos, push, admin gate, cron gate, memory.
//   node scripts/hosting/worker-checks.mjs [base] [inspector port]
import WebSocket from "ws";
const [base = "http://127.0.0.1:3244", port = "9244"] = process.argv.slice(2);
const say = (name, ...v) => console.log(`${name.padEnd(30)}`, ...v);
const get = async (path, headers = {}) => { const t = performance.now(), r = await fetch(base + path, { headers, redirect: "manual" }), b = Buffer.from(await r.arrayBuffer()); return { r, b, ms: Math.round(performance.now() - t) }; };
const cacheOf = (r) => r.headers.get("x-opennext-cache") ?? r.headers.get("x-nextjs-cache") ?? "-";

let x = await get("/admin"); say("proxy.ts: /admin, signed out", x.r.status, x.r.headers.get("location"));
x = await get("/"); say("redirect: /", x.r.status, x.r.headers.get("location"));
for (const i of [1, 2]) { x = await get("/fr/catalogue"); say(`catalogue, visit ${i}`, x.r.status, cacheOf(x.r)); }
x = await get("/api/trial?do=refresh"); say("revalidateTag(\"shop\")", x.r.status, x.b.toString().slice(0, 120));
for (const i of [1, 2, 3]) { await new Promise((d) => setTimeout(d, 800)); x = await get("/fr/catalogue"); say(`catalogue after refresh, ${i}`, x.r.status, cacheOf(x.r), `${x.ms} ms`); }
const home = (await get("/fr")).b.toString();
const photo = home.match(/\/_next\/image\?url=[^"\s]+/)?.[0].replaceAll("&amp;", "&");
if (photo) for (const a of ["image/avif,image/webp", "image/webp", "image/jpeg"]) { x = await get(photo, { accept: a }); say(`photo as ${a}`, x.r.status, x.r.headers.get("content-type"), x.b.length, "bytes", `${x.ms} ms`); }
x = await get("/api/trial?do=push"); say("web-push encrypts and signs", x.r.status, x.b.toString().slice(0, 160));
x = await get("/api/cron", { authorization: "Bearer wrong" }); say("cron, wrong secret", x.r.status, x.b.toString());
x = await get("/ar/miroir-rond-led.glb"); say("AR file route", x.r.status, x.b.length);
x = await get("/api/trial?do=error"); say("a thrown error", x.r.status);
x = await get("/api/trial"); say("process.cwd()", x.b.toString().slice(0, 100));
const t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(), ws = new WebSocket(t[0].webSocketDebuggerUrl);
await new Promise((ok) => (ws.onopen = ok)); ws.send(JSON.stringify({ id: 1, method: "Runtime.getHeapUsage" }));
await new Promise((ok) => (ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { say("JavaScript memory (MB)", JSON.stringify(Object.fromEntries(Object.entries(d.result ?? {}).map(([k, v]) => [k, +(v / 1048576).toFixed(1)])))); ok(); } }));
ws.close();
