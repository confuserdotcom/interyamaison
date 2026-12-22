// Writes a mirror's parts (lib/mirrorParts.ts) as one binary glTF, the file Android's Scene Viewer
// opens (ADR 0036). Written by hand rather than with three's GLTFExporter: that one needs a
// browser (FileReader, a canvas for every texture), and this runs on the server. glTF 2.0:
// https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
import type { Part, Scan } from "@/lib/mirrorParts";
import { linear, triangles } from "./mesh";

const FLOAT = 5126, UINT32 = 5125, ARRAY = 34962, ELEMENTS = 34963, REPEAT = 10497, LINEAR = 9729, LINEAR_MIPMAP = 9987;

/** jpeg bytes per scan, those that could be read; a look whose scan is missing wears its plain colour */
export type Scans = Partial<Record<Scan, Uint8Array>>;

export function toGlb(parts: Part[], scans: Scans = {}): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  /** appends bytes, 4-byte aligned, and returns its bufferView */
  const view = (bytes: Uint8Array, target?: number) => {
    const pad = (4 - (length % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); length += pad; }
    chunks.push(bytes);
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    length += bytes.byteLength;
    return bufferViews.length - 1;
  };
  const accessor = (data: Float32Array | Uint32Array, type: "SCALAR" | "VEC2" | "VEC3", target: number, bounds = false) => {
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
    const extra: Record<string, number[]> = {};
    if (bounds) {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < data.length; i++) { const k = i % 3; min[k] = Math.min(min[k], data[i]); max[k] = Math.max(max[k], data[i]); }
      Object.assign(extra, { min, max });
    }
    accessors.push({
      bufferView: view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), target),
      componentType: data instanceof Float32Array ? FLOAT : UINT32,
      count: data.length / size,
      type,
      ...extra,
    });
    return accessors.length - 1;
  };

  const images: object[] = [], textures: object[] = [];
  const textureOf = new Map<Scan, number>();
  const texture = (scan: Scan | undefined) => {
    const bytes = scan && scans[scan];
    if (!scan || !bytes) return undefined;
    if (!textureOf.has(scan)) {
      images.push({ bufferView: view(bytes), mimeType: "image/jpeg", name: scan });
      textures.push({ sampler: 0, source: images.length - 1 });
      textureOf.set(scan, textures.length - 1);
    }
    return { index: textureOf.get(scan)! };
  };

  const materials: object[] = [];
  const materialOf = new Map<string, number>();
  const primitives = parts.map(({ geometry, look }) => {
    if (!materialOf.has(look.name)) {
      const map = texture(look.map), normal = texture(look.normalMap);
      materials.push({
        name: look.name,
        pbrMetallicRoughness: {
          baseColorFactor: [...linear(look.color), 1],
          metallicFactor: look.metalness,
          roughnessFactor: look.roughness,
          ...(map ? { baseColorTexture: map } : {}),
        },
        ...(normal ? { normalTexture: normal } : {}),
        ...(look.emissive ? { emissiveFactor: linear(look.emissive) } : {}),
      });
      materialOf.set(look.name, materials.length - 1);
    }
    const t = triangles(geometry);
    const attributes: Record<string, number> = {
      POSITION: accessor(t.positions, "VEC3", ARRAY, true),
      NORMAL: accessor(t.normals, "VEC3", ARRAY),
    };
    // glTF reads a texture from its top-left corner, three from its bottom-left: v turns over
    if (t.uvs) attributes.TEXCOORD_0 = accessor(t.uvs.map((v, i) => (i % 2 ? 1 - v : v)), "VEC2", ARRAY);
    return { attributes, indices: accessor(t.indices, "SCALAR", ELEMENTS), material: materialOf.get(look.name)! };
  });

  const json = {
    asset: { version: "2.0", generator: "Interya mirror (lib/ar/glb.ts)" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "mirror" }],
    meshes: [{ primitives }],
    materials,
    ...(textures.length ? { textures, images, samplers: [{ magFilter: LINEAR, minFilter: LINEAR_MIPMAP, wrapS: REPEAT, wrapT: REPEAT }] } : {}),
    accessors,
    bufferViews,
    buffers: [{ byteLength: pad4(length) }],
  };

  const jsonBytes = padded(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const bin = new Uint8Array(pad4(length));
  let at = 0;
  for (const c of chunks) { bin.set(c, at); at += c.byteLength; }

  const total = 12 + 8 + jsonBytes.byteLength + 8 + bin.byteLength;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); // "glTF"
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true); // "JSON"
  out.set(jsonBytes, 20);
  const b = 20 + jsonBytes.byteLength;
  dv.setUint32(b, bin.byteLength, true);
  dv.setUint32(b + 4, 0x004e4942, true); // "BIN"
  out.set(bin, b + 8);
  return out;
}

const pad4 = (n: number) => Math.ceil(n / 4) * 4;
function padded(bytes: Uint8Array, fill: number) {
  const out = new Uint8Array(pad4(bytes.byteLength)).fill(fill);
  out.set(bytes);
  return out;
}
