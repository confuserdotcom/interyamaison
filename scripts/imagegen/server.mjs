/**
 * The image service on a developer's laptop: one HTTP door for the scripts that run there (the
 * CLI, the benchmark, the batch). Nothing in the site or the admin calls it (ADR 0033).
 * Start it with `npm run imagegen:serve`.
 *
 *   GET  /health     which backends can answer right now
 *   POST /v1/edit    { prompt, refs: [{ mime, data (base64) }], aspect?, seed?, backend? }
 *   POST /v1/place   { room, product (PNG with transparency: the part kept exact), look? (the whole product, when
 *                      only part of it is locked), box: { x, y, w }, what?, prompt?, aspect?, seed?, backend? }
 *
 * Both answer { image: { mime, data }, backend, model, ms, skipped[] } and /v1/place adds
 * { drift, driftWarn }. `skipped` lists the backends passed over and why, so a fallback to
 * Gemini is never silent.
 *
 * It listens on this computer only by default. Listening on the network needs IMAGEGEN_TOKEN,
 * sent as `Authorization: Bearer <token>`.
 */
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { backends, chain, settings } from "./config.mjs";
import { checkAsk, generate, GenError } from "./engine.mjs";
import { place } from "./place.mjs";

const MAX_BODY = 40 * 1024 * 1024;
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

export function makeServer(s = settings(), all = backends(s)) {
  if (!LOOPBACK.has(s.host) && !s.token) throw new Error("IMAGEGEN_TOKEN is required to listen beyond this computer");
  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      if (s.token && !authorised(req.headers.authorization, s.token)) return send(401, { error: "missing or wrong token" });
      const url = new URL(req.url ?? "/", "http://x");
      if (req.method === "GET" && url.pathname === "/health") {
        const out = {};
        for (const b of all) out[b.id] = { model: b.model, ...(await b.ready()) };
        return send(200, { mode: s.mode, backends: out });
      }
      if (req.method !== "POST" || !["/v1/edit", "/v1/place"].includes(url.pathname)) return send(404, { error: "not found" });
      const body = await readJson(req);
      const list = chain(s, all, body.backend);
      if (url.pathname === "/v1/edit") {
        const ask = checkAsk({ ...body, refs: (body.refs ?? []).map(pic) });
        const r = await generate(ask, list);
        return send(200, { image: out(r.picture), backend: r.backend, model: r.model, ms: r.ms, skipped: r.skipped });
      }
      const r = await place({ ...body, room: pic(body.room), product: pic(body.product), look: body.look ? pic(body.look) : undefined }, list);
      return send(200, { image: out(r.picture), backend: r.backend, model: r.model, ms: r.ms, skipped: r.skipped, drift: r.drift, driftWarn: r.driftWarn });
    } catch (e) {
      const err = e instanceof GenError ? e : null;
      const status = err?.backend === "request" ? 400 : err?.retry ? 503 : 502;
      if (status !== 400) console.error(new Date().toISOString(), e?.message ?? e);
      return send(status, { error: err?.message ?? "internal error", retry: !!err?.retry });
    }
  });
}

function pic(p) {
  if (!p || typeof p.data !== "string" || typeof p.mime !== "string") throw new GenError("request", "a picture needs mime and data (base64)");
  return { mime: p.mime, bytes: new Uint8Array(Buffer.from(p.data, "base64")) };
}

const out = (p) => ({ mime: p.mime, data: Buffer.from(p.bytes).toString("base64") });

function authorised(header, token) {
  const got = Buffer.from(String(header ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new GenError("request", "request is larger than 40 MB");
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new GenError("request", "body is not JSON");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = settings();
  makeServer(s).listen(s.port, s.host, () => {
    console.log(`imagegen listening on http://${s.host}:${s.port} (mode ${s.mode}, local ${s.comfyUrl}, gemini ${s.geminiKey ? "on" : "off"})`);
  });
}
