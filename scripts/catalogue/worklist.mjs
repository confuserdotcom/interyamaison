// Writes the pictures each product still needs, as a worklist (docs/catalogue/RENDERS.md, CON-166).
//
//   npm run catalogue:worklist [slug…] [-- --out worklist.json]           the live products (needs keys)
//   npm run catalogue:worklist -- --test [slug…] [--out worklist.json]     the test catalogue in the code
//   add --redo to list every picture again, as if none were there (a new render pipeline version)
//
// For each product: the configurations no picture covers yet, per required shot (lib/shop/coverage.ts).
// Each item is shaped like a batch.json item without `file` and `sha256`: a render pipeline or a
// photographer makes the picture, adds those two, and the batch comes back through import-batch.mjs.
// A mirror's item also carries `model`: the mirror drawn exactly as the 3D studio draws it (outline in
// metres, frame, light), so a renderer needs nothing else. Read-only; prints a line per product.
import "./ts.mjs";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const test = args.includes("--test");
const redo = args.includes("--redo");
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args[outAt + 1] : "worklist.json";
const slugs = args.filter((a, i) => !a.startsWith("--") && i !== outAt + 1);

const { SEED_PRODUCTS } = await import("@/lib/shop/catalog");
const { coverage, worklistItem } = await import("@/lib/shop/coverage");
const { studioQuery } = await import("@/lib/shop/pricing");
const { defaultChoices } = await import("@/lib/shop/choices");
const { fromQuery, shapeOutline, outerOutline } = await import("@/lib/mirror");

let products;
if (test) products = SEED_PRODUCTS;
else {
  const { needKeys, readProducts } = await import("./lib.mjs");
  needKeys("catalogue:worklist (or --test for the test catalogue)");
  products = (await readProducts()).map((r) => ({ ...r.data, slug: r.slug }));
}
if (slugs.length) {
  const unknown = slugs.filter((s) => !products.some((p) => p.slug === s));
  if (unknown.length) { console.error(`no product ${unknown.join(", ")}`); process.exit(1); }
  products = products.filter((p) => slugs.includes(p.slug));
}

const round = (pts) => pts.map(([x, y]) => [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000]);

/** what a renderer needs to draw the piece of one need; only mirrors for now (the studio's own outline) */
function model(p, shows) {
  if (p.config?.type !== "mirror") return undefined;
  const choices = { ...defaultChoices(p), ...Object.fromEntries(Object.entries(shows).filter(([k]) => k !== "size" && k !== "finish")) };
  const q = studioQuery(p, shows.size ?? p.variants[0].id, shows.finish, 1, choices);
  if (!q) return undefined;
  const s = fromQuery(new URLSearchParams(q));
  return {
    kind: "mirror", width: s.width, height: s.height, shape: s.shape, frame: s.frame, glass: s.glass, bevel: s.bevel,
    led: s.led, tone: s.tone, mount: s.mount, thickness: s.thickness,
    outline: round(shapeOutline(s, 96)), outer: round(outerOutline(s, 96)),
  };
}

const items = [];
const lines = [];
for (const p of products) {
  const c = coverage(redo ? { ...p, images: [] } : p);
  if (c.configurations === null) { lines.push(`  ${p.slug}: too many configurations to list, split the product`); continue; }
  for (const n of c.needs) {
    const m = model(p, n.shows);
    items.push({ ...worklistItem(n), ...(m ? { model: m } : {}) });
  }
  const more = c.total > c.needs.length ? ` (first ${c.needs.length} listed)` : "";
  lines.push(`  ${p.slug}: ${c.total} picture${c.total === 1 ? "" : "s"} missing across ${c.configurations} look${c.configurations === 1 ? "" : "s"}${more}`);
}

writeFileSync(out, `${JSON.stringify({ worklist: 1, at: new Date().toISOString(), source: test ? "test catalogue (lib/shop/catalog.ts)" : "live products", items }, null, 2)}\n`);
console.log(lines.join("\n"));
console.log(`${items.length} item${items.length === 1 ? "" : "s"} written to ${out}`);
