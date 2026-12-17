// Puts published room sets back in public/rooms/, for work that needs them on disk: the product
// renders (scripts/renders/render.py loads bath.glb) and offline work with NEXT_PUBLIC_ROOMS_BASE=/rooms/.
// The files live in storage and not in git since CON-53 (ADR 0003, step 4).
//
//   node scripts/rooms/download.mjs              every file the manifest names
//   node scripts/rooms/download.mjs bath.glb …   only these
//
// Reads lib/roomFiles.json, downloads base + path, and keeps a file only when its SHA-256 is the one
// the manifest gives, under its plain name (bath.glb). A file already there with that hash is skipped.
// Read-only towards storage; no key needed, the bucket is public.
//
// Each file version is fetched from storage once per machine (CON-259): a copy is kept by its
// SHA-256 next to the repository's shared .git folder, and every worktree takes it from there.
// The copy is a clone (copy-on-write on macOS), never a hard link, so a file that pack.mjs later
// rewrites in public/rooms/ can never change the shared copy.
import { constants, existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sharedFile } from "../db/shared-file.mjs";
import { DIR, LOCAL_BASE, readManifest, sha256 } from "./manifest.mjs";

const STORE = sharedFile("interya-rooms");

const m = await readManifest();
if (m.base === LOCAL_BASE) {
  console.error("lib/roomFiles.json serves the sets from public/rooms/ itself: there is nothing to download. Pack them with node scripts/rooms/pack.mjs.");
  process.exit(1);
}

const asked = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const unknown = asked.filter((f) => !m.files[f]);
if (unknown.length) {
  console.error(`not in lib/roomFiles.json: ${unknown.join(", ")}`);
  process.exit(1);
}

await mkdir(DIR, { recursive: true });
await mkdir(STORE, { recursive: true });
let bad = 0, got = 0, kept = 0, shared = 0;
for (const file of asked.length ? asked : Object.keys(m.files)) {
  const e = m.files[file];
  const to = join(DIR, file);
  if (existsSync(to) && sha256(await readFile(to)) === e.sha256) {
    kept++;
    continue;
  }
  const mine = join(STORE, e.sha256);
  if (existsSync(mine) && sha256(await readFile(mine)) === e.sha256) {
    await copyFile(mine, to, constants.COPYFILE_FICLONE);
    shared++;
    continue;
  }
  const url = `${m.base}${e.path}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    // never keep a file that is not the one the studio serves: a render or an offline build would
    // then show a set nobody else sees
    if (sha256(buf) !== e.sha256) throw new Error("its SHA-256 is not the one in lib/roomFiles.json");
    await writeFile(to, buf);
    await writeFile(mine, buf);
    got++;
    console.log(`ok   ${file} (${(buf.length / 1e6).toFixed(2)} MB)`);
  } catch (err) {
    bad++;
    console.error(`FAIL ${file}: ${err.message} (${url})`);
  }
}
console.log(`${got} downloaded, ${shared} from this machine's copy, ${kept} already there${bad ? `, ${bad} failed` : ""}, in public/rooms/`);
if (bad) process.exit(1);
