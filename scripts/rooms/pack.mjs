#!/usr/bin/env node
// Packs a room set built by build.py (scripts/rooms/out/<room>.glb) for the web:
//   public/rooms/<room>.glb       full: 1K textures, every triangle
//   public/rooms/<room>-lite.glb  low tier: 512 textures, about half the triangles, only the draped "lived-" cloths
//   public/rooms/<room>-probe.hdr the light seen from the mirror, unchanged
// Geometry is meshopt-compressed (EXT_meshopt_compression, decoded by three's GLTFLoader through
// drei's useGLTF). Textures are WebP (EXT_texture_webp): KTX2 needs toktx, which is not packaged
// for this machine yet; switch textureCompress to KTX2 once it is.
// Usage: node scripts/rooms/pack.mjs [room ...]   (every built room by default)
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplifyPrimitive, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { LOCAL_BASE, readManifest, scan, writeManifest } from "./manifest.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "out");
const PUBLIC = join(here, "..", "..", "public", "rooms");

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

// maxTris: no single piece keeps more triangles than this (a scanned plant or vase can carry
// 20–70k, more than a whole room should). maxError: how far simplification may move the surface
// (a share of the piece's size) to get there; it starts at 0.004 and doubles while the piece is
// still well over, so a woven basket or a candle cluster, all seams, still comes down.
// budget: the same limits as budget.mjs (1 MB = 1e6 bytes there too). The full set shares its
// 5 MB with the light probe, so the probe's size comes off it (withProbe).
const VARIANTS = [
  { suffix: "", size: 1024, quality: 80, maxTris: 12000, maxError: 0.016, budget: 5e6, withProbe: true },
  { suffix: "-lite", size: 512, quality: 72, maxTris: 4000, maxError: 0.032, lived: false, budget: 1.5e6 },
];

const triangles = (prim) => (prim.getIndices()?.getCount() ?? 0) / 3;

/**
 * Simplifies every primitive over `max` triangles towards `max`, loosening the error up to
 * `maxError`. The "lived-" props (a tea set, a basket, books) are hand-sized: a third of that.
 * With `wholePiece`, `max` holds for the piece rather than each of its primitives: a plant made
 * of several leaf primitives otherwise keeps several times the cap. Used only for a set still over
 * its budget (CON-128: salon-japandi's lite set, where a 17k-triangle plant outweighs every texture).
 */
function capTriangles(maxTris, maxError, wholePiece = false) {
  return (doc) => {
    for (const mesh of doc.getRoot().listMeshes()) {
      const cap = mesh.getName().startsWith("lived-") ? Math.round(maxTris / 3) : maxTris;
      const prims = mesh.listPrimitives();
      const total = prims.reduce((n, p) => n + triangles(p), 0);
      for (const prim of prims) {
        const max = wholePiece && total > cap ? Math.max(1, Math.round((cap * triangles(prim)) / total)) : cap;
        for (let error = 0.004; triangles(prim) > max * 1.1 && error <= maxError; error *= 2) {
          simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: max / triangles(prim), error, lockBorder: false });
        }
      }
    }
  };
}

/**
 * The baked ambient occlusion is one atlas for the whole set, on the second UV set (TEXCOORD_1,
 * which build.py names "lightmap"). Every material of a mesh that has that UV set gets it as its
 * occlusion texture; the contact-shadow planes have no second UV set and keep their own texture.
 */
/**
 * Drops the small "lived-" props and their contact shadows: the lite set is for slow phones and
 * connections. The draped cloths (a throw, a towel: one sheet, a texture the set mostly has
 * already) stay, so lived-in still reads as lived in there.
 */
const SOFT = /^lived-(throw|towel|jacket)/;
function dropLived(doc) {
  for (const node of doc.getRoot().listNodes()) if (node.getName().startsWith("lived-") && !SOFT.test(node.getName())) node.dispose();
}

function attachOcclusion(doc, room, png) {
  const root = doc.getRoot();
  const tex = doc.createTexture(`${room}-ao`).setImage(png).setMimeType("image/png");
  let n = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (!mat || !prim.getAttribute("TEXCOORD_1")) continue;
      if (mat.getOcclusionTexture() === tex) continue;
      mat.setOcclusionTexture(tex).setOcclusionStrength(1);
      mat.getOcclusionTextureInfo().setTexCoord(1);
      n++;
    }
  }
  if (!n) throw new Error(`${room}: no mesh has a lightmap UV set (TEXCOORD_1)`);
}

const built = (await readdir(OUT)).filter((f) => /^[a-z]+(-(riad|japandi|minimal))?\.glb$/.test(f)).map((f) => f.slice(0, -4));
const rooms = process.argv.length > 2 ? process.argv.slice(2) : built;
await mkdir(PUBLIC, { recursive: true });

async function packOne(room, v, quality, tight = false) {
  const doc = await io.read(join(OUT, `${room}.glb`));
  attachOcclusion(doc, room, await readFile(join(OUT, `${room}-ao.png`)));
  const steps = [...(v.lived === false ? [dropLived] : []), dedup(), prune(), weld(), capTriangles(v.maxTris, v.maxError, tight)];
  steps.push(
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [v.size, v.size], quality }),
    meshopt({ encoder: MeshoptEncoder, level: tight ? "high" : "medium" }),
    prune(),
  );
  await doc.transform(...steps);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  return io.writeBinary(doc);
}

for (const room of rooms) {
  for (const v of VARIANTS) {
    // Each set must stay within its budget (budget.mjs). A set that fits comes out exactly as
    // before. One over it gives way in two steps: first its geometry (the triangle cap holds for each
    // whole piece, and meshopt packs it tighter), then its textures, a few quality steps at a time
    // (never under 56). A slightly plainer room rather than a longer wait.
    const probe = v.withProbe ? (await stat(join(OUT, `${room}-probe.hdr`))).size : 0;
    const limit = v.budget - probe;
    let quality = v.quality;
    let bytes = await packOne(room, v, quality);
    const tight = bytes.byteLength > limit;
    if (tight) bytes = await packOne(room, v, quality, true);
    while (bytes.byteLength > limit && quality > 56) {
      quality -= 4;
      bytes = await packOne(room, v, quality, true);
    }
    const to = join(PUBLIC, `${room}${v.suffix}.glb`);
    await writeFile(to, bytes);
    const note = (tight ? "  (geometry packed tighter to fit)" : "") + (quality === v.quality ? "" : `  (textures at quality ${quality} to fit ${v.budget / 1e6} MB${probe ? " with the probe" : ""})`);
    console.log(`${room}${v.suffix}.glb  ${((await stat(to)).size / 1e6).toFixed(2)} MB${note}`);
  }
  await copyFile(join(OUT, `${room}-probe.hdr`), join(PUBLIC, `${room}-probe.hdr`));
}

// Point lib/roomFiles.json at what was just packed (ADR 0003). While the sets are served from the
// site, that is the whole manifest; once they live in storage, publish.mjs uploads and rewrites it.
const m = await readManifest().catch(() => ({ base: LOCAL_BASE }));
if (m.base === LOCAL_BASE) {
  await writeManifest(LOCAL_BASE, (await scan()).map((f) => ({ ...f, path: f.file })));
  console.log("lib/roomFiles.json updated");
} else {
  console.log(`the sets are served from ${m.base}: run node scripts/rooms/publish.mjs to upload them (docs/runbooks/assets.md)`);
}

