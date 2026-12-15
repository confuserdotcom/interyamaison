#!/usr/bin/env node
/**
 * Fetches what the renderer needs from Poly Haven (CC0: free to use in the catalogue, no credit needed):
 * - the photographed interiors that light each scene and that the mirror shows (render.py HDRI);
 * - the photographed wall, floor and stone surfaces of the room shot (render.py TEX_CACHE).
 * They are large (about 25 MB per interior), so they live in a cache outside the repo:
 *
 *     node scripts/renders/hdri.mjs            # into ~/Library/Caches/interya-renders/{hdri,tex}
 *     INTERYA_HDRI=/a INTERYA_TEX=/b node scripts/renders/hdri.mjs   # elsewhere; render.py reads the same two
 *
 * A file already there with the right MD5 is not fetched again. A file whose MD5 does not match
 * Poly Haven's is refused and removed, so a render never runs on a broken download.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// keep in step with HDRI and textured(...) in render.py
const HDRIS = ["brown_photostudio_02", "lebombo"];
const TEXTURES = ["white_plaster_02", "floor_tiles_06", "marble_01"];
const MAPS = { diff: "Diffuse", nor: "nor_gl", rough: "Rough" };
const DIR = process.env.INTERYA_HDRI ?? join(homedir(), "Library", "Caches", "interya-renders", "hdri");
const TEX = process.env.INTERYA_TEX ?? join(DIR, "..", "tex");
const HEADERS = { "User-Agent": "interya-render-pipeline/1.0" };

const md5 = (buf) => createHash("md5").update(buf).digest("hex");

async function files(slug) {
  const res = await fetch(`https://api.polyhaven.com/files/${slug}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`${slug}: Poly Haven answered ${res.status}`);
  return res.json();
}

/** one file, checked against Poly Haven's MD5; kept when already there and right */
async function get({ url, md5: want }, file, label) {
  if (existsSync(file) && md5(readFileSync(file)) === want) return console.log(`ok      ${label} (already there)`);
  const bin = Buffer.from(await (await fetch(url, { headers: HEADERS })).arrayBuffer());
  if (md5(bin) !== want) {
    rmSync(file, { force: true });
    throw new Error(`${label}: MD5 mismatch, download refused`);
  }
  writeFileSync(file, bin);
  console.log(`fetched ${label} (${Math.round(bin.length / 1e6)} MB)`);
}

mkdirSync(DIR, { recursive: true });
mkdirSync(TEX, { recursive: true });
for (const slug of HDRIS) await get((await files(slug)).hdri["4k"].hdr, join(DIR, `${slug}_4k.hdr`), slug);
for (const slug of TEXTURES) {
  const f = await files(slug);
  for (const [kind, map] of Object.entries(MAPS)) await get(f[map]["2k"].jpg, join(TEX, `${slug}_${kind}_2k.jpg`), `${slug} ${kind}`);
}
console.log(`interiors in ${DIR}, surfaces in ${TEX}`);
