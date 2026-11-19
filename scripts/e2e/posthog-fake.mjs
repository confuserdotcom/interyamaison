// A stand-in for PostHog on this machine, for scripts/e2e/analytics.mjs: it keeps the events
// the site sends (POST /i/v0/e/), hands them back (GET /events), and answers the dashboard's
// queries with fixed figures when the personal key is right.
//   node scripts/e2e/posthog-fake.mjs 3199
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3199);
const events = [];
const queries = [];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS" };
const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json", ...cors }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  let body = "";
  for await (const c of req) body += c;
  if (req.method === "POST" && req.url.startsWith("/i/v0/e")) {
    try { events.push({ ...JSON.parse(body), cookie: req.headers.cookie ?? null }); } catch { events.push({ bad: body }); }
    return json(res, 200, { status: 1 });
  }
  if (req.method === "GET" && req.url === "/events") return json(res, 200, events);
  if (req.method === "DELETE" && req.url === "/events") { events.length = 0; return json(res, 200, {}); }
  if (req.method === "GET" && req.url === "/queries") return json(res, 200, queries);
  if (req.method === "POST" && req.url === "/api/projects/1/query/") {
    if (req.headers.authorization !== "Bearer phx_e2e") return json(res, 401, { detail: "bad key" });
    const q = JSON.parse(body).query.query;
    queries.push(q);
    if (q.includes("SELECT toString(properties.source)")) return json(res, 200, { results: [["instagram", 140], ["google", 60], ["direct", 30]] });
    if (q.includes("SELECT toString(properties.page)")) return json(res, 200, { results: [["/", 300], ["/configurateur", 150]] });
    return json(res, 200, { results: [[230, 640, 150, 90, 30, 12]] });
  }
  json(res, 404, {});
}).listen(port, () => console.log(`posthog fake on ${port}`));
