// A stand-in for Meta's WhatsApp Cloud API on this machine, for the browser tests:
// `node scripts/e2e/whatsapp-fake.mjs 3197`, with the build's WHATSAPP_API_URL=http://127.0.0.1:3197.
// POST /v21.0/<phone id>/messages keeps the message and answers an id, like Meta; GET /sent lists them; DELETE /sent clears.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3197);
let sent = [];
createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "POST" && /^\/v21\.0\/[^/]+\/messages$/.test(req.url ?? "")) {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.headers.authorization !== "Bearer wa_e2e") return send(401, { error: { message: "bad token" } });
      const id = `wamid.out-${sent.length + 1}`;
      sent.push({ id, ...JSON.parse(raw) });
      send(200, { messaging_product: "whatsapp", messages: [{ id }] });
    });
    return;
  }
  if (req.url === "/sent" && req.method === "GET") return send(200, sent);
  if (req.url === "/sent" && req.method === "DELETE") { sent = []; return send(200, {}); }
  send(404, {});
}).listen(port, "127.0.0.1", () => console.log(`whatsapp stand-in on ${port}`));
