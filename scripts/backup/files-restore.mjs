// Puts the Storage files of a backup back into a project: the other half of files.mjs (ADR 0023).
// Run it after the database restore, so the buckets exist. Overwrites a file with the same path.
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup/files-restore.mjs <files dir>
// <files dir> is the backup's files/ folder: one folder per bucket, files.txt and manifest.tsv.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [dir] = process.argv.slice(2);
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!dir || !url || !key) { console.error("usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup/files-restore.mjs <files dir>"); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const entries = readFileSync(join(dir, "manifest.tsv"), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
const done = {}, failed = [];
for (const [bucket, path, type] of entries) {
  // the content type the file had: a bucket that only takes images or PDFs refuses anything else
  const { error } = await sb.storage.from(bucket).upload(path, readFileSync(join(dir, bucket, path)), { contentType: type, upsert: true });
  if (error) failed.push(`${bucket}/${path}: ${error.message}`);
  else done[bucket] = (done[bucket] ?? 0) + 1;
}
for (const line of readFileSync(join(dir, "files.txt"), "utf8").trim().split("\n")) {
  const [bucket, want] = line.split(" ");
  console.log(`${bucket}: ${done[bucket] ?? 0} of ${want} files put back`);
}
if (failed.length) { for (const f of failed) console.error(`cannot write ${f}`); process.exit(1); }
