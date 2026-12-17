// The catalogue as three spreadsheets (CON-154). Guide for people: catalogue/README.md.
//
//   npm run catalogue:check              read catalogue/*.csv, list problems and what would change. Writes nothing.
//   npm run catalogue:save               the same, then save the changes to the database in .env.local
//   npm run catalogue:export             write catalogue/*.csv from the database (or the code's test data)
//
// Options: --dir <folder> (sheets elsewhere than catalogue/), --from-code (compare with or export the
// code's test data, not the database), --force (export over sheets that differ), --remote (save to a
// database that is not on this computer: the owner says yes first, AGENTS.md).
// Exit 0: done or nothing to do. 1: problems in the sheets, listed. 2: keys missing or refused.
import "./ts.mjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SB_URL, auth, needKeys, readProducts } from "./lib.mjs";

const { productsToSheets, sheetsToProducts, describeChanges, readCsv, writeCsv } = await import("../../lib/admin/catalogueSheet.ts");
const { SEED_PRODUCTS } = await import("../../lib/shop/catalog.ts");

const args = process.argv.slice(2);
const cmd = args[0];
const has = (f) => args.includes(f);
const dir = has("--dir") ? args[args.indexOf("--dir") + 1] : "catalogue";
// rules.csv is optional: without it, each product keeps the rules it has (ADR 0014)
const FILES = ["products", "sizes", "choices", "rules"];
const OPTIONAL = ["rules"];
const fromCode = has("--from-code") || !(SB_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const where = fromCode ? "the test data in the code" : `the database at ${new URL(SB_URL).host}`;

/** the products as they are now: database rows, or the code's test data */
async function current() {
  if (fromCode) return SEED_PRODUCTS.map((p, i) => ({ row: null, p, position: (i + 1) * 10 }));
  const rows = await readProducts().catch((e) => {
    console.error(`Could not read ${where} (${e.cause?.code ?? e.message}). Is it running? To work on the code's test data instead, add --from-code.`);
    process.exit(2);
  });
  return rows.map((r) => ({ row: r, p: { ...r.data, slug: r.slug }, position: r.position }));
}

if (cmd === "export") {
  const now = await current();
  const sheets = productsToSheets(now.sort((a, b) => a.position - b.position).map((x) => x.p));
  const differ = FILES.filter((f) => existsSync(join(dir, `${f}.csv`)) && readFileSync(join(dir, `${f}.csv`), "utf8") !== writeCsv(sheets[f]));
  if (differ.length && !has("--force")) {
    console.error(`${differ.map((f) => `${f}.csv`).join(", ")} in ${dir}/ hold something else. Nothing written, so no edit is lost.\nAdd --force to replace them with ${where}.`);
    process.exit(2);
  }
  mkdirSync(dir, { recursive: true });
  for (const f of FILES) writeFileSync(join(dir, `${f}.csv`), writeCsv(sheets[f]));
  console.log(`Wrote ${dir}/products.csv, sizes.csv, choices.csv and rules.csv from ${where}: ${now.length} products.`);
  process.exit(0);
}

if (cmd !== "check" && cmd !== "save") {
  console.error("Use: npm run catalogue:check | catalogue:save | catalogue:export (see catalogue/README.md)");
  process.exit(2);
}

// save goes to the database in .env.local; one not on this computer needs the owner's yes first
if (cmd === "save") {
  if (has("--from-code")) { console.error("save writes to the database; leave out --from-code."); process.exit(2); }
  needKeys("catalogue:save");
  const host = new URL(SB_URL).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host) && !has("--remote")) {
    console.error(`${host} is not on this computer. Saving there needs the owner's yes (AGENTS.md); then run again with --remote.`);
    process.exit(2);
  }
}

const missing = FILES.filter((f) => !OPTIONAL.includes(f) && !existsSync(join(dir, `${f}.csv`)));
if (missing.length) {
  console.error(`Not found in ${dir}/: ${missing.map((f) => `${f}.csv`).join(", ")}. Download each tab of the spreadsheet as CSV with these names.`);
  process.exit(2);
}
const sheets = Object.fromEntries(FILES.filter((f) => existsSync(join(dir, `${f}.csv`))).map((f) => [f, readCsv(readFileSync(join(dir, `${f}.csv`), "utf8"))]));
const now = await current();
const { products, problems, warnings } = sheetsToProducts(sheets, now.map((x) => x.p));

if (problems.length) {
  console.error(`${problems.length} problem${problems.length > 1 ? "s" : ""} to fix in the sheets (nothing was saved):`);
  for (const m of problems) console.error(`  ✗ ${m}`);
  process.exit(1);
}
// worth knowing, but they stop nothing: the sheets are read and can be saved as they are
for (const m of warnings) console.log(`  ! ${m}`);

const plan = [];
for (const x of products) {
  const before = now.find((n) => n.p.slug === x.product.slug);
  const changes = before ? describeChanges(before.p, x.product) : [];
  if (before && before.position !== x.position) changes.push("moved in the list");
  if (!before || changes.length) plan.push({ ...x, before, changes });
}
const untouched = now.filter((n) => !products.some((x) => x.product.slug === n.p.slug));

console.log(`Sheets read: ${products.length} products, no problem. Compared with ${where}.`);
for (const x of plan) {
  if (!x.before) {
    const from = Math.min(...x.product.variants.map((v) => v.price));
    console.log(`  + new: ${x.product.name} (${x.product.slug}), ${x.product.variants.length} size(s) from ${from} DH${x.hidden ? ", hidden until it has a photo (add it in Admin › Produits)" : ""}`);
  } else console.log(`  ~ ${x.product.name}: ${x.changes.join("; ")}`);
}
if (!plan.length) console.log("  Nothing to change.");
console.log(`  ${products.length - plan.length} product(s) unchanged.`);
if (untouched.length) console.log(`  Not in the sheets, left as they are: ${untouched.map((n) => n.p.name).join(", ")}. To hide a product, keep its line and write "no" under "on sale".`);

if (cmd === "check") {
  if (plan.length) console.log("\nNothing saved. To save: npm run catalogue:save");
  process.exit(0);
}

if (!plan.length) process.exit(0);

const call = async (path, method, body) => {
  const res = await fetch(`${SB_URL}/rest/v1/products${path}`, {
    method, headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
  return res.json();
};
let saved = 0;
for (const x of plan) {
  const p = x.product;
  const row = { category: p.category, position: x.position, active: p.active !== false, featured: !!p.featured, data: p };
  try {
    if (!x.before) await call("", "POST", { slug: p.slug, ...row });
    else if (!(await call(`?id=eq.${encodeURIComponent(x.before.row.id)}&version=eq.${x.before.row.version}`, "PATCH", row)).length)
      throw new Error("changed by someone else since it was read; run again");
    saved++;
  } catch (e) { console.error(`  ✗ ${p.name}: ${e.message}`); }
}
console.log(`\nSaved ${saved} of ${plan.length} to ${new URL(SB_URL).host}.`);
process.exit(saved === plan.length ? 0 : 1);
