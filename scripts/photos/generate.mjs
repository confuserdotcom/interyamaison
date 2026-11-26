// Catalogue photographs with Gemini (decision 11A, eng D8). Server-side only: never import from app code.
//
//   node scripts/photos/generate.mjs [--only slug,slug] [--max 20] [--optional] [--hero] [--upload] [--out .photos-out]
//
// For each product: the packshot first, from the product's reference photo; then every other shot
// with that packshot as reference, so the object stays the same. Resumable: a picture already in
// --out is skipped. Retries 429/500/503 with backoff (3 tries), logs failures to <out>/failures.log,
// rejects pictures under the shot's minimum width. --upload sends each JPEG to the Supabase Storage
// bucket `products` at <slug>/<shot>[-<finish>].jpg. Keys come from .env.local and are never printed.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { HERO_PROMPT, plan, storagePath } from "../../lib/ai/shotPlan.ts";
import { JOBS } from "./products.mjs";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const OUT = opt("out", ".photos-out");
const MAX = Number(opt("max", 20));
const ONLY = opt("only", "")?.split(",").filter(Boolean) ?? [];
const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

if (!KEY) { console.error("GEMINI_API_KEY is missing from .env.local"); process.exit(1); }
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (flag("upload") && (!SB_URL || !SB_KEY)) {
  console.error("--upload needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { mkdirSync(OUT, { recursive: true }); appendFileSync(join(OUT, "failures.log"), `${new Date().toISOString()} ${msg}\n`); console.error(`  ✗ ${msg}`); };
const manifestFile = join(OUT, "manifest.json");
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : {};
const saveManifest = () => writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));

/** one Gemini call: reference image(s) + prompt → image bytes; retries on rate limits and overload */
async function gemini(prompt, refs, aspect) {
  const big = /gemini-3/.test(MODEL);
  const body = {
    contents: [{ parts: [...refs.map((r) => ({ inline_data: { mime_type: r.mime, data: r.data.toString("base64") } })), { text: prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: aspect, ...(big ? { imageSize: "2K" } : {}) } },
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify(body), signal: AbortSignal.timeout(180_000),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (res.ok) {
      const json = await res.json();
      const part = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
      const d = part?.inlineData ?? part?.inline_data;
      if (d) return Buffer.from(d.data, "base64");
      throw new Error(`no image returned (${json?.candidates?.[0]?.finishReason ?? "unknown"})`);
    }
    const full = await res.text();
    const text = full.slice(0, 160);
    // free-tier keys have no image quota at all: retrying cannot help, stop the whole run
    if (res.status === 429 && full.includes("FreeTier")) {
      console.error("Gemini says this key is on the free tier, which has no quota for image models.\nEnable billing on the Google Cloud project of GEMINI_API_KEY (aistudio.google.com → API keys → Set up billing), then run again.");
      process.exit(2);
    }
    if ([0, 429, 500, 503].includes(res.status) && attempt < 3) { await sleep(4000 * 2 ** attempt); continue; }
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
}

async function upload(path, bytes) {
  const res = await fetch(`${SB_URL}/storage/v1/object/products/${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${SB_KEY}`, "Content-Type": "image/jpeg", "x-upsert": "true", "cache-control": "31536000" }, body: bytes,
  });
  if (!res.ok) throw new Error(`upload ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
  return `${SB_URL}/storage/v1/object/public/products/${path}`;
}

const refOf = (file) => ({ mime: file.endsWith(".png") ? "image/png" : "image/jpeg", data: readFileSync(file) });
let made = 0;

/** makes (or reuses) one picture, checks its size, writes the JPEG, uploads when asked */
async function one(key, file, prompt, refs, aspect, minWidth, { upscaleTo } = {}) {
  if (existsSync(file)) { console.log(`  = ${key} (kept)`); return true; }
  if (made >= MAX) { console.log(`  … ${key} (over --max ${MAX})`); return false; }
  made++;
  try {
    let img = sharp(await gemini(prompt, refs, aspect));
    const { width = 0, height = 0 } = await img.metadata();
    let upscaled = false;
    if (upscaleTo && width < upscaleTo) { img = img.resize({ width: upscaleTo, kernel: "lanczos3" }); upscaled = true; }
    else if (width < minWidth) throw new Error(`too small: ${width}px wide, needs ${minWidth}`);
    const jpg = await img.jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, jpg);
    const meta = await sharp(jpg).metadata();
    manifest[key] = { file, w: meta.width, h: meta.height, upscaled, model: MODEL, status: "proposed", at: new Date().toISOString() };
    console.log(`  ✓ ${key} ${meta.width}x${meta.height}${upscaled ? ` (upscaled from ${width}x${height})` : ""}`);
    saveManifest();
    return true;
  } catch (e) {
    fail(`${key}: ${e.message}`);
    return false;
  }
}

if (flag("hero")) {
  console.log("hero");
  await one("hero", join(OUT, "hero.jpg"), HERO_PROMPT, [], "16:9", 1200, { upscaleTo: 2400 });
}

for (const job of JOBS.filter((j) => !ONLY.length || ONLY.includes(j.slug))) {
  console.log(job.slug);
  const specs = plan(job, { optional: flag("optional") });
  const pack = join(OUT, job.slug, "packshot.jpg");
  for (const s of specs) {
    const key = `${job.slug}/${s.shot}${s.finish ? `-${s.finish}` : ""}`;
    const file = join(OUT, `${key}.jpg`);
    const ref = s.shot === "packshot" && !s.finish ? refOf(join("public", job.ref)) : existsSync(pack) ? refOf(pack) : null;
    if (!ref) { fail(`${key}: packshot missing, skipped`); continue; }
    await one(key, file, s.prompt, [ref], s.aspect, s.aspect === "16:9" ? 1200 : 800);
  }
}

if (flag("upload")) {
  console.log("upload");
  for (const [key, m] of Object.entries(manifest)) {
    if (m.url || !existsSync(m.file)) continue;
    const [slug, rest] = key.includes("/") ? key.split("/") : ["site", key];
    const [shot, ...fin] = rest.split("-");
    try {
      m.url = await upload(storagePath(slug, shot, fin.join("-") || undefined, "jpg"), readFileSync(m.file));
      console.log(`  ↑ ${key}`);
      saveManifest();
    } catch (e) { fail(e.message); }
  }
}
console.log(`done: ${made} generated this run, model ${MODEL}. See ${manifestFile}`);
