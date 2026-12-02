// Fails when a packed room set is over its download budget (docs/specs/2026-11-26-visualizer-v3-design.md):
// the full set plus its light probe at most 5 MB, the lite set (tier 0) at most 1.5 MB.
// Runs in `npm run check`. No rooms yet: nothing to check.
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const DIR = join(import.meta.dirname, "..", "..", "public", "rooms");
const MB = 1e6;
const FULL = 5 * MB, LITE = 1.5 * MB;

const files = new Set(await readdir(DIR).catch(() => []));
const size = async (f) => (files.has(f) ? (await stat(join(DIR, f))).size : 0);
const rooms = [...files].filter((f) => f.endsWith(".glb") && !f.endsWith("-lite.glb")).map((f) => f.slice(0, -4));

let bad = 0;
for (const room of rooms) {
  const full = (await size(`${room}.glb`)) + (await size(`${room}-probe.hdr`));
  const lite = await size(`${room}-lite.glb`);
  const ok = full <= FULL && lite > 0 && lite <= LITE;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "OVER"} ${room}: full + probe ${(full / MB).toFixed(2)} / ${FULL / MB} MB, lite ${lite ? (lite / MB).toFixed(2) : "missing"} / ${LITE / MB} MB`);
}
if (bad) {
  console.error(`${bad} room set(s) over budget or missing a lite set`);
  process.exit(1);
}
