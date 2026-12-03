// Uploads the packed room sets in public/rooms/ to the "room-sets" storage bucket, each under a
// name with its content hash (living.3f9a1c2b4d5e.glb), then points lib/roomFiles.json at them.
// A file already uploaded is skipped, so a re-run only sends what changed.
// See docs/runbooks/assets.md and ADR 0003.
//
//   node scripts/rooms/publish.mjs --local
//       to the local Supabase (`npm run db:start`); for trying it out, never committed
//   ROOMS_SUPABASE_URL=https://<project>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/rooms/publish.mjs --yes
//       to a remote project. The owner runs this: it writes to a remote storage bucket.
//       The key comes from the shell only. Never put it in a file in the repo.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { DIR, hashedName, readManifest, scan, writeManifest } from "./manifest.mjs";

const BUCKET = "room-sets";
const YEAR = String(365 * 24 * 3600);
const TYPES = { glb: "model/gltf-binary", hdr: "image/vnd.radiance" };

let url, key;
if (process.argv.includes("--local")) {
  const out = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const st = JSON.parse(out.slice(out.indexOf("{")));
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL)) throw new Error("--local: the Supabase running here is not local");
  url = st.API_URL;
  key = st.SERVICE_ROLE_KEY;
} else {
  url = process.env.ROOMS_SUPABASE_URL;
  key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("set ROOMS_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the shell, or pass --local");
  if (!process.argv.includes("--yes")) throw new Error(`this uploads to ${url}. Run again with --yes to go ahead.`);
}

const files = await scan();
if (!files.length) throw new Error("no room set files in public/rooms/: run pack.mjs first");

const db = createClient(url, key, { auth: { persistSession: false } });
let sent = 0, kept = 0;
for (const f of files) {
  const path = hashedName(f.file, f.sha256);
  const body = await readFile(join(DIR, f.file));
  const { error } = await db.storage.from(BUCKET).upload(path, body, { contentType: TYPES[f.file.split(".").pop()], cacheControl: YEAR, upsert: false });
  if (!error) sent++;
  // the same name means the same bytes: already there is fine
  else if (/exists|Duplicate/i.test(error.message)) kept++;
  else throw new Error(`${f.file}: ${error.message}`);
  f.path = path;
}

const base = `${url.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/`;
// Once the sets are out of git, public/rooms/ only holds what was just packed: keep the other
// sets as the manifest already lists them in this bucket, so publishing one room drops none.
const before = await readManifest().catch(() => null);
const kept_ = before?.base === base ? Object.entries(before.files).filter(([file]) => !files.some((f) => f.file === file)).map(([file, e]) => ({ file, ...e })) : [];
await writeManifest(base, [...files, ...kept_]);
console.log(`uploaded ${sent}, already there ${kept}, other sets kept ${kept_.length}; lib/roomFiles.json now points at ${base}`);
