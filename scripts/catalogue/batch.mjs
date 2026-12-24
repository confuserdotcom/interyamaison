// The rules a render batch must meet before anything is uploaded (ADR 0013, CON-157). Pure: the
// import script reads the folder and the products, this decides. Tested in batch.test.ts.
import { MIN } from "../../lib/ai/shotPlan.ts";
import { hashedName, readProposal, showsErrors } from "../../lib/shop/images.ts";

const FILE = /^[A-Za-z0-9._-]+\.(png|jpe?g)$/;
const WIDE = new Set(["room", "scale"]);

/**
 * Checks a batch.json against the files on disk and the products in the database.
 * batch: the parsed batch.json. products: [{ slug, data }]. files: Map file name → { sha256, bytes, w, h, format }.
 * Answers every problem found (the batch is refused as a whole if there is one) and, when there is
 * none, the plan: one upload per item, with its Storage path and the record for the product's
 * `proposed` list. The pipeline's `inputs` (its own cache key) is not kept: the site never reads it.
 */
export function checkBatch(batch, products, files) {
  const errors = [];
  const plan = [];
  const b = batch ?? {};
  for (const k of ["pipeline", "version", "at"]) if (typeof b[k] !== "string" || !b[k]) errors.push(`batch.json: "${k}" is missing`);
  if (!Array.isArray(b.items) || !b.items.length) return { errors: [...errors, "batch.json: \"items\" is empty"], plan };
  if (b.items.length > 500) return { errors: [...errors, "batch.json: more than 500 items, split the batch"], plan };
  const bySlug = new Map(products.map((p) => [p.slug, p.data]));
  const seen = new Set();

  b.items.forEach((it, n) => {
    const at = `item ${n + 1}${it?.file ? ` (${it.file})` : ""}`;
    if (typeof it?.file !== "string" || !FILE.test(it.file)) { errors.push(`${at}: "file" must be a PNG or JPEG name in the batch folder`); return; }
    const p = bySlug.get(it.slug);
    if (!p) { errors.push(`${at}: no product "${it.slug}"`); return; }
    const f = files.get(it.file);
    if (!f) { errors.push(`${at}: file not found in the folder`); return; }
    const prop = readProposal({ shot: it.shot, shows: it.shows ?? {}, source: it.source ?? "render", sha256: it.sha256, bytes: f.bytes, w: it.w, h: it.h, from: `${b.pipeline} ${b.version}`.slice(0, 200) });
    if (!prop.ok) { errors.push(`${at}: ${prop.error}`); return; }
    const v = prop.value;
    if (f.sha256 !== v.sha256) errors.push(`${at}: sha256 does not match the file`);
    if (f.w !== v.w || f.h !== v.h) errors.push(`${at}: the file is ${f.w}×${f.h}, batch.json says ${v.w}×${v.h}`);
    if (!["png", "jpeg"].includes(f.format)) errors.push(`${at}: ${f.format} file, PNG or JPEG only`);
    // an ambiance picture stands beside the atelier's portrait photos: 4:5, and no wider than its tool draws (CON-453)
    const ambiance = v.source === "ambiance";
    const least = ambiance ? MIN[v.shot] : 2 * MIN[v.shot];
    if (v.w < least) errors.push(`${at}: ${v.w} px wide, a ${v.shot} needs at least ${least}`);
    const wide = WIDE.has(v.shot) && !ambiance;
    const ratio = wide ? 16 / 9 : 4 / 5;
    if (Math.abs(v.w / v.h - ratio) / ratio > 0.01) errors.push(`${at}: a ${v.shot} is ${wide ? "16:9" : "4:5"}, this one is ${v.w}×${v.h}`);
    errors.push(...showsErrors(p, v.shows, at));
    const key = `${it.slug}|${v.shot}|${JSON.stringify(Object.entries(v.shows).sort())}`;
    if (seen.has(key)) errors.push(`${at}: another item is the same ${v.shot} of the same choices`);
    seen.add(key);
    const ext = f.format === "png" ? "png" : "jpg";
    const name = hashedName(v.shot, v.sha256, ext);
    // record: what goes in the product's `proposed` once the file is uploaded (the script adds src)
    plan.push({ file: it.file, slug: it.slug, path: `${it.slug}/${name}`, contentType: ext === "png" ? "image/png" : "image/jpeg", record: { ...v, at: b.at } });
  });
  return errors.length ? { errors, plan: [] } : { errors, plan };
}
