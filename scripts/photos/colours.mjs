#!/usr/bin/env node
// The average colour of every picture the site ships in public/ (photos, catalogue seed, materials),
// written to lib/photoColours.json. <Pic> paints it under a picture while it loads, so a slow phone
// sees the right tone instead of a bare box (CON-365). Product photos from the admin carry their own
// `bg` already (ADR 0015); this covers the static ones.
//
//   node scripts/photos/colours.mjs          # rewrite lib/photoColours.json
//   node scripts/photos/colours.mjs --check  # exit 1 when a picture is missing from it (npm run check)

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { averageColour } from "../catalogue/colour.mjs";

// "opening": the catalogue film's first frame, its main photo since CON-369
const DIRS = ["photos", "catalog", "materials", "opening", "ambiance"];
const OUT = "lib/photoColours.json";
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = DIRS.flatMap((d) => walk(join("public", d))).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).sort();
const src = (f) => "/" + f.slice("public/".length).split("\\").join("/");

if (process.argv.includes("--check")) {
  const have = JSON.parse(readFileSync(OUT, "utf8"));
  const missing = files.map(src).filter((s) => !have[s]);
  if (missing.length) { console.error(`photo colours missing for: ${missing.join(", ")}\nrun: node scripts/photos/colours.mjs`); process.exit(1); }
  console.log(`photo colours: ${files.length} pictures, all coloured`);
  process.exit(0);
}
const map = {};
for (const f of files) map[src(f)] = await averageColour(readFileSync(f));
writeFileSync(OUT, JSON.stringify(map, null, 2) + "\n");
console.log(`${OUT}: ${files.length} pictures`);
