// Proves the room manifest points at files that really exist where it says they do (CON-56).
// lib/roomFiles.json is the only address the studio reads: if a set is rebuilt and the manifest is
// committed without publishing, every visitor asks storage for a file that is not there, and CI is
// green the whole time. This turns that silent breakage into a red build with a name and a fix.
//
//   node scripts/rooms/check-manifest.mjs
//
// It checks the two things nothing else does:
//   1. every file the manifest names is reachable at base + path. HEAD requests, a few seconds.
//      Skipped when base is local: with "/rooms/" the site serves the files from public/ and
//      budget.mjs already compares them against the manifest on disk.
//   2. the size the manifest claims for each file is the size where it is served from. A wrong
//      size means the manifest was written from different bytes than the ones published, which is
//      how a stale set reaches visitors with every other check green.
// budget.mjs owns the download budget and the disk copy; this script stays out of its way.
import { readManifest } from "./manifest.mjs";

const FIX = "run node scripts/rooms/publish.mjs --yes (owner), then commit lib/roomFiles.json";
const MANIFEST_KEYS = ["base", "files"];

/** the manifest names base + path; a local base ("/rooms/") is a prefix, not a URL */
const address = (base, path) => `${base}${path}`;

async function head(url) {
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20000) });
    return { ok: res.ok, status: res.status, bytes: Number(res.headers.get("content-length")) };
  } catch (err) {
    return { ok: false, status: err.name === "TimeoutError" ? "timed out" : `network error: ${err.message}` };
  }
}

const manifest = await readManifest();
const base = manifest.base;
const isRemote = /^https?:\/\//i.test(base);
const names = Object.keys(manifest.files).sort();
const bad = [];

// the manifest has no extra keys: a typo'd field would otherwise pass unnoticed
const stray = Object.keys(manifest).filter((k) => !MANIFEST_KEYS.includes(k));
if (stray.length) bad.push(`lib/roomFiles.json has a field the scripts do not write: ${stray.join(", ")}`);
for (const file of names) {
  const e = manifest.files[file];
  if (!e || typeof e.path !== "string" || !e.path || typeof e.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(e.sha256)
      || typeof e.bytes !== "number" || !(e.bytes > 0)) {
    bad.push(`incomplete entry: ${file} (needs path, a 64 character sha256 and bytes)`);
  }
}

// 1. every entry resolves, and is the size the manifest says
let reachable = 0;
if (isRemote) {
  console.log(`checking ${names.length} file(s) against ${base}…`);
  // a handful at a time: the bucket is public and fast, but 75 sockets at once invites a 429
  for (let i = 0; i < names.length; i += 8) {
    const batch = names.slice(i, i + 8);
    const results = await Promise.all(batch.map((file) => head(address(base, manifest.files[file].path))));
    results.forEach((res, i) => {
      if (!res.ok) return void bad.push(`missing where the manifest points: ${batch[i]} (${address(base, manifest.files[batch[i]].path)}) HTTP ${res.status}`);
      reachable++;
      const claimed = manifest.files[batch[i]].bytes;
      // Content-Length is missing on some responses; only a real mismatch is a problem
      if (res.bytes > 0 && res.bytes !== claimed) bad.push(`wrong size: ${batch[i]} is ${res.bytes} bytes in storage, the manifest says ${claimed}`);
    });
  }
  console.log(`${reachable} of ${names.length} file(s) reachable`);
} else {
  console.log(`base is "${base}": the site serves these files from public/rooms/, so nothing was fetched`);
}

if (bad.length) {
  console.error(`${bad.length} problem(s):\n${bad.join("\n")}\n\nThe fix: ${FIX}.`);
  process.exit(1);
}
console.log(`room manifest is sound: ${names.length} file(s) named${isRemote ? `, every one reachable and the size it claims` : "served from the site"}`);
