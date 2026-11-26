// A stand-in push service on this machine: keeps what it was sent; /push/gone-* answers 410.
//   node scripts/e2e/push-fake.mjs 3196
import { createServer } from "node:http";
const port = Number(process.argv[2] ?? 3196);
let sent = [];
createServer((req, res) => {
  if (req.method === "GET" && req.url === "/sent") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(sent)); }
  if (req.method === "DELETE" && req.url === "/sent") { sent = []; res.writeHead(204); return res.end(); }
  const m = req.url?.match(/^\/push\/([\w-]+)$/);
  if (req.method === "POST" && m) {
    const chunks = []; req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const ok = /^vapid t=.+, k=/.test(req.headers.authorization ?? "") && req.headers["content-encoding"] === "aes128gcm";
      sent.push({ id: m[1], ok, bytes: Buffer.concat(chunks).length, at: Date.now() });
      res.writeHead(m[1].startsWith("gone-") ? 410 : ok ? 201 : 400); res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(port, "127.0.0.1", () => console.log(`push stand-in on ${port}`));
