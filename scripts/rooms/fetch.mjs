#!/usr/bin/env node
// Downloads every model in sources.json (glTF + its buffers and textures) into
// scripts/rooms/.cache/<id>/, and every surface scan into .cache/tex/<id>/, skipping what is
// already there.
// Usage: node scripts/rooms/fetch.mjs [id ...]
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { models, textures = {} } = JSON.parse(await readFile(join(here, "sources.json"), "utf8"));
const only = process.argv.slice(2);
const exists = (p) => stat(p).then(() => true, () => false);

async function get(url, to) {
  if (await exists(to)) return false;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await mkdir(dirname(to), { recursive: true });
  await writeFile(to, Buffer.from(await r.arrayBuffer()));
  return true;
}

for (const [id, m] of Object.entries(models)) {
  if (only.length && !only.includes(id)) continue;
  if (m.from !== "polyhaven") throw new Error(`${id}: unknown source ${m.from}`);
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const entry = files.gltf?.[m.res]?.gltf;
  if (!entry) throw new Error(`${id}: no glTF at ${m.res}`);
  const dir = join(here, ".cache", id);
  let n = 0;
  if (await get(entry.url, join(dir, `${id}.gltf`))) n++;
  for (const [rel, f] of Object.entries(entry.include ?? {})) if (await get(f.url, join(dir, rel))) n++;
  console.log(`${id}: ${n ? `${n} file(s) downloaded` : "cached"}`);
}

// the surface scans of the pieces build.py draws itself: colour, OpenGL normal, roughness
const MAPS = { Diffuse: "color", nor_gl: "normal", Rough: "rough" };
for (const [id, t] of Object.entries(textures)) {
  if (only.length && !only.includes(id)) continue;
  if (t.from !== "polyhaven") throw new Error(`${id}: unknown source ${t.from}`);
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  let n = 0;
  for (const [key, name] of Object.entries(MAPS)) {
    const url = files[key]?.[t.res]?.jpg?.url;
    if (!url) throw new Error(`${id}: no ${key} at ${t.res}`);
    if (await get(url, join(here, ".cache", "tex", id, `${name}.jpg`))) n++;
  }
  console.log(`${id}: ${n ? `${n} map(s) downloaded` : "cached"}`);
}
