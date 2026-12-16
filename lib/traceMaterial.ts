import * as THREE from "three";

/**
 * What each material becomes for the path-traced photo (CON-28). The path
 * tracer reads only lit materials (standard, physical), and it makes light,
 * shadow and reflection itself. So the light the screen paints on (glows,
 * halos, sun patches, contact shadows) is hidden, the mirror's glass becomes
 * a true mirror, and the unlit parts (the neon's glow shader, LED bands,
 * pictures) glow their own colour. Pure: it never changes the material given.
 *
 * Returns the material itself (keep it), a new one (swap, then dispose), or
 * null (hide the mesh for the photo).
 */
export function forTrace(m: THREE.Material): THREE.Material | null {
  // light painted on: real light replaces it
  if (m.blending !== THREE.NormalBlending) return null;
  if (m instanceof THREE.ShaderMaterial) {
    const u = m.uniforms;
    // the neon tube (PieceModel Neon): uColor at uGain
    if (u.uColor?.value instanceof THREE.Color) {
      return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: u.uColor.value, emissiveIntensity: typeof u.uGain?.value === "number" ? u.uGain.value : 1 });
    }
    return null;
  }
  // drei's MeshReflectorMaterial (MirrorGlass): the only material with a `mirror`
  if ("mirror" in m && m instanceof THREE.MeshStandardMaterial) {
    return new THREE.MeshStandardMaterial({ color: m.color, metalness: 1, roughness: 0 });
  }
  if (m instanceof THREE.MeshBasicMaterial) {
    // a soft shadow or overlay drawn on top: see-through and kept out of depth
    if (m.transparent && !m.depthWrite) return null;
    return new THREE.MeshStandardMaterial({
      // the map is kept as the colour map too: the tracer reads see-through edges (a label's rounded corners) from it
      color: 0x000000, map: m.map, emissive: m.color, emissiveMap: m.map, emissiveIntensity: 1,
      transparent: m.transparent, opacity: m.opacity, alphaMap: m.alphaMap, side: m.side,
    });
  }
  return m;
}

/**
 * How long the realistic photo may take, and how many samples are enough.
 * A phone gets less: its GPU is slower and it heats up, and the client is
 * waiting with the phone in hand. The photo stops at whichever comes first.
 */
export function traceBudget(phone: boolean): { ms: number; samples: number } {
  return phone ? { ms: 12_000, samples: 96 } : { ms: 20_000, samples: 256 };
}

/**
 * A copy of the geometry with every attribute as plain 32-bit floats, or null
 * when it already is. The path tracer merges the whole room into one buffer
 * whose number type comes from the first mesh it meets (three-gpu-pathtracer
 * 0.0.28). The room sets ship quantized (normalized 16-bit positions), so one
 * such mesh made every world position clamp to [-1, 1]: the whole room shrank
 * into a 2 m cube behind the camera and the photo came out as the background
 * colour alone. Pure: the geometry given is left as it is.
 */
export function floatGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const attrs = Object.entries(g.attributes);
  const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) =>
    !("isInterleavedBufferAttribute" in a && a.isInterleavedBufferAttribute) && a.array instanceof Float32Array && !a.normalized;
  if (attrs.every(([, a]) => plain(a))) return null;
  const f = new THREE.BufferGeometry();
  for (const [name, a] of attrs) {
    if (plain(a)) { f.setAttribute(name, a); continue; }
    const out = new Float32Array(a.count * a.itemSize);
    // getComponent reads through interleaving and undoes the normalization
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    f.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  f.setIndex(g.index);
  for (const gr of g.groups) f.addGroup(gr.start, gr.count, gr.materialIndex);
  f.boundingBox = g.boundingBox?.clone() ?? null;
  f.boundingSphere = g.boundingSphere?.clone() ?? null;
  return f;
}
