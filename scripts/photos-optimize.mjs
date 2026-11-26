// Re-encode public/photos and public/materials JPEGs: max 2400px wide, mozjpeg q82.
// Never enlarges; overwrites only when the result is smaller. Run: node scripts/photos-optimize.mjs
import { readdirSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { join, extname } from "node:path";
import sharp from "sharp";

let before = 0;
let after = 0;
for (const dir of ["public/photos", "public/materials", "public/catalog"]) {
  let files = [];
  try { files = readdirSync(dir); } catch { continue; }
  for (const name of files) {
    if (![".jpg", ".jpeg"].includes(extname(name).toLowerCase())) continue;
    const f = join(dir, name);
    const old = statSync(f).size;
    const out = await sharp(readFileSync(f)).rotate().resize({ width: 2400, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    const keep = out.length < old;
    if (keep) writeFileSync(f, out);
    before += old;
    after += keep ? out.length : old;
    console.log(`${f}: ${(old / 1024).toFixed(0)} KB -> ${((keep ? out.length : old) / 1024).toFixed(0)} KB${keep ? "" : " (kept)"}`);
  }
}
console.log(`total: ${(before / 1048576).toFixed(2)} MB -> ${(after / 1048576).toFixed(2)} MB`);
