// Copies every file in the Storage buckets to a folder: Supabase's database backups never include
// them, on any plan (ADR 0023). Needs the project URL and its service-role key in the environment.
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup/files.mjs <out dir> [bucket …]
// Without buckets, every bucket of the project. Writes <out dir>/<bucket>/<path>, files.txt
// (bucket, files, bytes) and manifest.tsv (bucket, path, content type, sha256: a bucket refuses an
// upload without its allowed type, so files-restore.mjs needs it; files-check.mjs compares the
// sha256 after a restore, CON-392). Exits non-zero if any file could not be read.
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// --skip=a,b leaves those buckets out. The nightly backup skips room-sets (CON-259): 287 MB that
// can be rebuilt (scripts/rooms/ and the copy on the atelier's machine, see download.mjs), and
// copying it every night would cost more than the free plan's whole monthly egress.
const args = process.argv.slice(2);
const skip = new Set(args.filter((a) => a.startsWith("--skip=")).flatMap((a) => a.slice(7).split(",")).filter(Boolean));
const [out, ...only] = args.filter((a) => !a.startsWith("--skip="));
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!out || !url || !key) { console.error("usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup/files.mjs <out dir> [bucket …]"); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** every file under a prefix, with its content type; folders come back as entries without an id */
async function walk(bucket, prefix = "") {
  const found = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id) found.push({ path: p, type: e.metadata?.mimetype ?? "application/octet-stream" });
      else found.push(...(await walk(bucket, p)));
    }
    if (data.length < 1000) return found;
  }
}

const { data: all, error } = await sb.storage.listBuckets();
if (error) throw error;
const buckets = (only.length ? only : all.map((b) => b.id).sort()).filter((b) => !skip.has(b));
for (const b of skip) console.log(`${b}: skipped`);
const lines = [], manifest = [];
let failed = 0;
for (const bucket of buckets) {
  let files = 0, bytes = 0;
  for (const { path: p, type } of await walk(bucket)) {
    const { data, error: de } = await sb.storage.from(bucket).download(p);
    if (de) { console.error(`cannot read ${bucket}/${p}: ${de.message}`); failed++; continue; }
    const buf = Buffer.from(await data.arrayBuffer());
    const to = join(out, bucket, p);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, buf);
    manifest.push(`${bucket}\t${p}\t${type}\t${createHash("sha256").update(buf).digest("hex")}`);
    files++; bytes += buf.length;
  }
  lines.push(`${bucket} ${files} ${bytes}`);
  console.log(`${bucket}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB`);
}
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "files.txt"), lines.join("\n") + "\n");
writeFileSync(join(out, "manifest.tsv"), manifest.map((l) => l + "\n").join(""));
if (failed) { console.error(`${failed} file(s) could not be read`); process.exit(1); }
