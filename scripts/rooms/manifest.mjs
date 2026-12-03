// The room set manifest (lib/roomFiles.json): which file the studio downloads for each set, how big
// it is, and its content hash. See docs/architecture/decisions/0003-room-sets-outside-git.md.
//
//   node scripts/rooms/manifest.mjs           write the manifest from the files in public/rooms/,
//                                             served from the site itself (base "/rooms/")
//   node scripts/rooms/manifest.mjs --check   fail when a file in public/rooms/ differs from the
//                                             manifest (run after pack.mjs, before publishing)
//
// publish.mjs uploads the files to storage and rewrites the manifest with the storage address.
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const ROOT = join(import.meta.dirname, "..", "..");
export const DIR = join(ROOT, "public", "rooms");
export const MANIFEST = join(ROOT, "lib", "roomFiles.json");
export const LOCAL_BASE = "/rooms/";

/** the packed files a set is made of: <stem>.glb, <stem>-lite.glb, <stem>-probe.hdr */
export const isSetFile = (f) => /^[a-z]+(-[a-z]+)?(-lite)?\.glb$|^[a-z]+(-[a-z]+)?-probe\.hdr$/.test(f);

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** the name a file is stored under: its content hash in the name, so it can be cached for ever */
export const hashedName = (file, hash) => file.replace(/\.(glb|hdr)$/, `.${hash.slice(0, 12)}.$1`);

/** every set file on disk with its size and hash; [] when public/rooms/ is empty or missing */
export async function scan(dir = DIR) {
  const names = (await readdir(dir).catch(() => [])).filter(isSetFile).sort();
  return Promise.all(names.map(async (file) => {
    const buf = await readFile(join(dir, file));
    return { file, bytes: buf.length, sha256: sha256(buf) };
  }));
}

export async function readManifest() {
  return JSON.parse(await readFile(MANIFEST, "utf8"));
}

/** keys sorted, so a re-run with the same files gives the same text and no diff */
export async function writeManifest(base, entries) {
  const files = {};
  for (const e of [...entries].sort((a, b) => a.file.localeCompare(b.file))) files[e.file] = { path: e.path, bytes: e.bytes, sha256: e.sha256 };
  await writeFile(MANIFEST, `${JSON.stringify({ base, files }, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const found = await scan();
  if (process.argv.includes("--check")) {
    const m = await readManifest();
    let bad = 0;
    for (const f of found) {
      const e = m.files[f.file];
      if (!e || e.sha256 !== f.sha256) {
        bad++;
        console.error(`${e ? "changed" : "missing"}: ${f.file} (run publish.mjs, or manifest.mjs for local files)`);
      }
    }
    if (bad) process.exit(1);
    console.log(`manifest matches the ${found.length} file(s) in public/rooms/`);
  } else {
    if (!found.length) throw new Error("no room set files in public/rooms/: run pack.mjs first");
    await writeManifest(LOCAL_BASE, found.map((f) => ({ ...f, path: f.file })));
    console.log(`wrote lib/roomFiles.json: ${found.length} file(s), served from ${LOCAL_BASE}`);
  }
}
