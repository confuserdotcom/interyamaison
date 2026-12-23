// Imports a render batch as proposed pictures (ADR 0013, CON-157).
//
//   node scripts/catalogue/import-batch.mjs <folder>            checks only, uploads nothing
//   node scripts/catalogue/import-batch.mjs <folder> --upload   checks, then uploads
//
// The folder holds the pictures and one batch.json (format: docs/catalogue/RENDERS.md). Every item
// is checked against the live products first: one unknown option, wrong size or wrong hash refuses
// the whole batch. Each picture goes to the products bucket as <slug>/<shot>-<hash12>.<ext>, and its
// details (what it shows, source, hash, size) into the product's `proposed` list. Nothing goes
// live: a person approves each picture in Admin › Produits › Studio photo. Running it twice is
// safe. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; writes to the database it names.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { averageColour } from "./colour.mjs";
import { checkBatch } from "./batch.mjs";
import { SB_URL, YEAR_CACHE, auth, needKeys, publicUrl, readProducts, writeProductData } from "./lib.mjs";

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith("--"));
const upload = args.includes("--upload");
if (!dir) { console.error("usage: node scripts/catalogue/import-batch.mjs <folder> [--upload]"); process.exit(2); }
needKeys("import-batch");

let batch;
try { batch = JSON.parse(readFileSync(join(dir, "batch.json"), "utf8")); } catch (e) { console.error(`batch.json: ${e.message}`); process.exit(1); }

const files = new Map();
for (const name of readdirSync(dir).filter((n) => /\.(png|jpe?g)$/i.test(n))) {
  const bytes = readFileSync(join(dir, name));
  const meta = await sharp(bytes).metadata();
  files.set(name, { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.byteLength, w: meta.width, h: meta.height, format: meta.format });
}

const { errors, plan } = checkBatch(batch, await readProducts(), files);
if (errors.length) {
  console.error(`batch refused, nothing uploaded (${errors.length} problem${errors.length > 1 ? "s" : ""}):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log(`batch ok: ${plan.length} picture${plan.length > 1 ? "s" : ""}`);
for (const u of plan) console.log(`  ${u.file} → ${u.path}`);
if (!upload) { console.log("checked only. Add --upload to send them."); process.exit(0); }

/** puts one object in the bucket; a name already there holds the same bytes (the name is their hash) */
async function put(path, body, type) {
  const res = await fetch(`${SB_URL}/storage/v1/object/products/${path}`, {
    method: "POST", headers: { ...auth(), "Content-Type": type, "cache-control": YEAR_CACHE }, body, signal: AbortSignal.timeout(60000),
  });
  if (res.ok) return "sent";
  const text = await res.text();
  if (/exists|duplicate/i.test(text)) return "already there";
  throw new Error(`${path}: HTTP ${res.status} ${text.slice(0, 160)}`);
}

let failed = 0;
const sent = new Map(); // slug → records whose file is in Storage
for (const u of plan) {
  try {
    const body = readFileSync(join(dir, u.file));
    console.log(`  ↑ ${u.path} (${await put(u.path, body, u.contentType)})`);
    // its average colour, painted behind it while it loads (kept when approved)
    sent.set(u.slug, [...(sent.get(u.slug) ?? []), { src: publicUrl(u.path), ...u.record, bg: await averageColour(body) }]);
  } catch (e) { failed++; console.error(`  ✗ ${e.message}`); }
}

// then list them on their product as proposed: read again just before writing, so the version is fresh
const rows = new Map((await readProducts()).map((r) => [r.slug, r]));
for (const [slug, records] of sent) {
  const row = rows.get(slug);
  if (!row) { failed++; console.error(`  ✗ ${slug}: product removed meanwhile, its files stay unlisted`); continue; }
  const srcs = new Set(records.map((r) => r.src));
  const live = new Set(row.data.images.map((i) => i.src));
  const add = records.filter((r) => !live.has(r.src)); // already approved: nothing to propose
  const proposed = [...(row.data.proposed ?? []).filter((r) => !srcs.has(r.src)), ...add];
  try {
    await writeProductData(row, { ...row.data, proposed });
    console.log(`  ✓ ${slug}: ${add.length} proposed`);
  } catch (e) { failed++; console.error(`  ✗ ${e.message}`); }
}
console.log(failed ? `${failed} step(s) failed: run again, files already sent are kept.` : "done. Approve them in Admin › Produits › Studio photo.");
process.exit(failed ? 1 : 0);
