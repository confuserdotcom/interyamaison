// Checks a files restore (CON-392): every file of the backup's manifest.tsv is read back from the
// restored project, byte for byte (size and sha256), and a few rows that name a file are checked to
// find it there. Run after files-restore.mjs, against the throwaway copy only.
//   SUPABASE_URL=http://127.0.0.1:… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup/files-check.mjs <files dir>
// Prints one line per bucket (files in the backup, restored, matched) and exits non-zero on any
// file missing or different, or any checked row whose file is not there.
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [dir] = process.argv.slice(2);
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!dir || !url || !key) { console.error("usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup/files-check.mjs <files dir>"); process.exit(2); }
// the check reads every file: never against the live project, whose egress is counted (CON-259)
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) { console.error(`refusing: ${url} is not a local copy`); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

const entries = readFileSync(join(dir, "manifest.tsv"), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
const want = Object.fromEntries(readFileSync(join(dir, "files.txt"), "utf8").trim().split("\n").filter(Boolean).map((l) => l.split(" ")).map(([b, n]) => [b, +n]));
const per = {}, bad = [];
for (const [bucket, path, , hash] of entries) {
  const s = (per[bucket] ??= { restored: 0, matched: 0 });
  const { data, error } = await sb.storage.from(bucket).download(path);
  if (error) { bad.push(`missing ${bucket}/${path}: ${error.message}`); continue; }
  s.restored++;
  const got = Buffer.from(await data.arrayBuffer());
  const copy = readFileSync(join(dir, bucket, path));
  // an older manifest has no sha256 column: the backup's own copy is the reference then
  if (got.length === copy.length && sha(got) === (hash || sha(copy))) s.matched++;
  else bad.push(`different ${bucket}/${path}: ${got.length} bytes restored, ${copy.length} in the backup`);
}
for (const bucket of Object.keys(want).sort()) {
  const s = per[bucket] ?? { restored: 0, matched: 0 };
  console.log(`${bucket}: ${want[bucket]} files in the backup, ${s.restored} restored, ${s.matched} matched`);
  if (s.matched !== want[bucket]) bad.push(`${bucket}: ${s.matched} of ${want[bucket]} files match`);
}

// rows that name a file: the restored database and the restored files must agree. Five rows per
// table is enough to catch a bucket put back under the wrong name or paths that lost a prefix.
const refs = [
  ["order_photos", "path", "work"],
  ["shop_receipts", "path", "receipts"],
  ["gallery_photos", "path", "gallery"],
  ["request_files", "path", "request-files"],
  ["invoices", "pdf_path", "invoices"],
];
const backed = new Set(entries.map(([b, p]) => `${b}/${p}`));
for (const [table, col, bucket] of refs) {
  const { data, error } = await sb.from(table).select(col).not(col, "is", null).limit(5);
  if (error) { bad.push(`cannot read ${table}: ${error.message}`); continue; }
  let found = 0;
  for (const r of data) {
    // a row whose file was already gone on live is not the restore's fault: said, not failed
    if (!backed.has(`${bucket}/${r[col]}`)) { console.log(`::warning::${table}.${col} names ${bucket}/${r[col]}, missing on live too`); continue; }
    const { error: de } = await sb.storage.from(bucket).download(r[col]);
    if (de) bad.push(`${table}.${col} names ${bucket}/${r[col]}, which is not there`);
    else found++;
  }
  console.log(`${table}: ${found} of ${data.length} rows find their file in ${bucket}`);
}

if (bad.length) { for (const b of bad.slice(0, 20)) console.error(b); console.error(`${bad.length} problem(s)`); process.exit(1); }
console.log(`all ${entries.length} files restored and matched`);
