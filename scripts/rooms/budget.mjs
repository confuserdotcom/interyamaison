// Fails when a room set is over its download budget (docs/specs/2026-11-26-visualizer-v3-design.md):
// the full set plus its light probe at most 5 MB, the lite set (tier 0) at most 1.5 MB.
// Sizes come from public/rooms/ when a file is there (what pack.mjs last made, so what publish
// will upload), else from the manifest (lib/roomFiles.json). The files are not in git (ADR 0003,
// CON-53), so on a fresh clone every size comes from the manifest. Reading only the manifest measured the published sets:
// a set packed over budget passed until it was uploaded (CON-128). Also fails when the manifest says the site serves a file
// ("/rooms/") that is not in public/rooms/, or one there differs from it: that would be a 404 or a
// wrong set in the studio. Runs in `npm run check`.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { DIR, LOCAL_BASE, readManifest, scan } from "./manifest.mjs";

const MB = 1e6;
const FULL = 5 * MB, LITE = 1.5 * MB;

const m = await readManifest();
const size = (f) => (existsSync(join(DIR, f)) ? statSync(join(DIR, f)).size : m.files[f]?.bytes ?? 0);
const rooms = Object.keys(m.files).filter((f) => f.endsWith(".glb") && !f.endsWith("-lite.glb")).map((f) => f.slice(0, -4));

let bad = 0;
for (const room of rooms) {
  const full = size(`${room}.glb`) + size(`${room}-probe.hdr`);
  const lite = size(`${room}-lite.glb`);
  const ok = full <= FULL && lite > 0 && lite <= LITE && size(`${room}-probe.hdr`) > 0;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "OVER"} ${room}: full + probe ${(full / MB).toFixed(2)} / ${FULL / MB} MB, lite ${lite ? (lite / MB).toFixed(2) : "missing"} / ${LITE / MB} MB`);
}

// public/rooms/ holds what pack.mjs last made, or what download.mjs fetched; it is empty on a fresh
// clone. A file there must match the manifest: served from the site, else it would be a 404 or a
// wrong set; served from storage, a set packed but never published would pass the budget above on
// the old sizes (CON-48: two lite sets over budget went unseen that way).
const local = m.base === LOCAL_BASE;
const disk = new Map((await scan()).map((f) => [f.file, f.sha256]));
for (const [file, e] of Object.entries(m.files)) {
  if (!existsSync(join(DIR, file))) {
    if (local) { bad++; console.error(`missing: the manifest serves ${file} from the site, but it is not in public/rooms/`); }
  } else if (disk.get(file) !== e.sha256) {
    bad++;
    console.error(local
      ? `changed: public/rooms/${file} differs from the manifest; run node scripts/rooms/manifest.mjs`
      : `not published: public/rooms/${file} differs from the manifest; run node scripts/rooms/publish.mjs --yes (docs/runbooks/assets.md)`);
  }
}

if (bad) {
  console.error(`${bad} room set problem(s)`);
  process.exit(1);
}
