// A stand-in for Resend on this machine, for the browser tests: `node scripts/e2e/mail-fake.mjs 3198`.
// POST /emails keeps the message and answers an id, like Resend; GET /mails lists them; DELETE /mails clears.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3198);
let mails = [];
createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "POST" && req.url === "/emails") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.headers.authorization !== "Bearer re_e2e") return send(401, { message: "bad key" });
      const m = JSON.parse(raw);
      const id = `mail-${mails.length + 1}`;
      mails.push({ id, ...m });
      send(200, { id });
    });
    return;
  }
  if (req.url === "/mails" && req.method === "GET") return send(200, mails);
  if (req.url === "/mails" && req.method === "DELETE") { mails = []; return send(200, {}); }
  send(404, {});
}).listen(port, "127.0.0.1", () => console.log(`mail stand-in on ${port}`));
