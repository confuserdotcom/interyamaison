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
