// Checks every product's pictures in the database it names (ADR 0013, CON-157). Read-only.
//
//   node scripts/catalogue/check-images.mjs
//
// For each product, active or not: the rules of checkImages (every picture shows choices the product
// offers, illustrations say so, hash and size well formed, no two pictures of the same shot and
// choices), then one HEAD per file in our own bucket: it must answer, and its size must match
// `bytes` when the picture carries one. Pictures waiting in `proposed` are checked the same way.
// Then, for information, how many pictures each product still lacks (lib/shop/coverage.ts, CON-166);
// a missing picture is not a problem, the gallery and the placeholder cover it (ADR 0015).
// Exit 0: all good. 1: problems, listed. 2: keys missing. Needs NEXT_PUBLIC_SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY (inactive products count too).
import "./ts.mjs";
import { SB_URL, needKeys, readProducts } from "./lib.mjs";

const { checkImages, showsErrors } = await import("@/lib/shop/images");
const { coverage } = await import("@/lib/shop/coverage");

needKeys("check-images");
const OWN = `${SB_URL}/storage/v1/object/public/products/`;

/** answers a problem, or null when the file is there with the expected size */
async function headProblem(src, bytes) {
  try {
    const res = await fetch(src, { method: "HEAD", signal: AbortSignal.timeout(15000) });
    if (!res.ok) return `HTTP ${res.status}`;
    const len = Number(res.headers.get("content-length"));
    if (bytes && len && len !== bytes) return `${len} bytes, the product says ${bytes}`;
    return null;
  } catch (e) { return e.message; }
}

const problems = [];
const missing = [];
let files = 0;
for (const { slug, data: p } of await readProducts()) {
  const c = coverage({ ...p, slug }, undefined, { cap: 0 });
  if (c.configurations === null) missing.push(`  ${slug}: too many configurations to count`);
  else if (c.total) missing.push(`  ${slug}: ${c.total} picture${c.total === 1 ? "" : "s"} missing across ${c.configurations} look${c.configurations === 1 ? "" : "s"}`);
  for (const m of checkImages(p)) problems.push(`${slug}: ${m}`);
  for (const x of p.proposed ?? []) for (const m of showsErrors(p, x.shows ?? {}, `proposée ${x.shot}`)) problems.push(`${slug}: ${m}`);
  const own = [...p.images, ...(p.proposed ?? [])].filter((i) => typeof i.src === "string" && i.src.startsWith(OWN));
  files += own.length;
  const heads = await Promise.all(own.map(async (i) => [i.src, await headProblem(i.src, i.bytes)]));
  for (const [src, m] of heads) if (m) problems.push(`${slug}: ${src.slice(OWN.length)}: ${m}`);
}

if (missing.length) console.log(`still to make (npm run catalogue:worklist lists them):\n${missing.join("\n")}`);
if (problems.length) {
  console.error(`${problems.length} problem${problems.length > 1 ? "s" : ""}:`);
  for (const m of problems) console.error(`  ✗ ${m}`);
  process.exit(1);
}
console.log(`pictures ok (${files} file${files === 1 ? "" : "s"} in Storage checked)`);
