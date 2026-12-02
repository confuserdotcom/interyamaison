#!/usr/bin/env node
// Packs a room set built by build.py (scripts/rooms/out/<room>.glb) for the web:
//   public/rooms/<room>.glb       full: 1K textures, every triangle
//   public/rooms/<room>-lite.glb  low tier: 512 textures, about half the triangles
//   public/rooms/<room>-probe.hdr the light seen from the mirror, unchanged
// Geometry is meshopt-compressed (EXT_meshopt_compression, decoded by three's GLTFLoader through
// drei's useGLTF). Textures are WebP (EXT_texture_webp): KTX2 needs toktx, which is not packaged
// for this machine yet; switch textureCompress to KTX2 once it is.
// Usage: node scripts/rooms/pack.mjs [room ...]   (every built room by default)
import { copyFile, mkdir, readFile, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplifyPrimitive, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "out");
const PUBLIC = join(here, "..", "..", "public", "rooms");

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

// maxTris: no single piece keeps more triangles than this (a scanned plant or vase can carry
// 20–70k, more than a whole room should); simplification stops early where it would show.
const VARIANTS = [
  { suffix: "", size: 1024, quality: 80, maxTris: 12000 },
  { suffix: "-lite", size: 512, quality: 72, maxTris: 4000 },
];

/** Simplifies every primitive over `max` triangles towards `max`. */
function capTriangles(max) {
  return (doc) => {
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const tris = (prim.getIndices()?.getCount() ?? 0) / 3;
        if (tris > max) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: max / tris, error: 0.004, lockBorder: false });
      }
    }
  };
}

/**
 * The baked ambient occlusion is one atlas for the whole set, on the second UV set (TEXCOORD_1,
 * which build.py names "lightmap"). Every material of a mesh that has that UV set gets it as its
 * occlusion texture; the contact-shadow planes have no second UV set and keep their own texture.
 */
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

const built = (await readdir(OUT)).filter((f) => /^[a-z]+\.glb$/.test(f)).map((f) => f.slice(0, -4));
const rooms = process.argv.length > 2 ? process.argv.slice(2) : built;
await mkdir(PUBLIC, { recursive: true });

for (const room of rooms) {
  for (const v of VARIANTS) {
    const doc = await io.read(join(OUT, `${room}.glb`));
    attachOcclusion(doc, room, await readFile(join(OUT, `${room}-ao.png`)));
    const steps = [dedup(), prune(), weld(), capTriangles(v.maxTris)];
    steps.push(
      textureCompress({ encoder: sharp, targetFormat: "webp", resize: [v.size, v.size], quality: v.quality }),
      meshopt({ encoder: MeshoptEncoder, level: "medium" }),
      prune(),
    );
    await doc.transform(...steps);
    doc.createExtension(EXTMeshoptCompression).setRequired(true);
    const to = join(PUBLIC, `${room}${v.suffix}.glb`);
    await io.write(to, doc);
    console.log(`${room}${v.suffix}.glb  ${((await stat(to)).size / 1e6).toFixed(2)} MB`);
  }
  await copyFile(join(OUT, `${room}-probe.hdr`), join(PUBLIC, `${room}-probe.hdr`));
}
