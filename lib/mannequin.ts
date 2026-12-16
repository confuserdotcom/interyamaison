import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The studio's person for scale, as an artist's plaster mannequin: turned limbs, ball joints, no
 * face, deliberately not photoreal (a realistic body next to a photoreal room reads as a stranger
 * in the client's home). An adult's proportions for a height of 1: eyes at 0.936, shoulders at
 * 0.82, hips at 0.53, knees at 0.29. Feet on the floor, facing -z (the wall), so the mirror shows
 * the front.
 *
 * Built in code rather than loaded (CON-219): nothing to download, no licence to track, and the
 * whole figure is one merged geometry, so with one material it costs one draw call.
 */

const SEG = 18;

type P = [number, number, number];

/**
 * A turned part from a to b: profile is [share along the part, radius] pairs, radii in shares of
 * the height. sx, sz flatten the section (a torso is wider than deep).
 */
function turned(a: P, b: P, profile: [number, number][], sx = 1, sz = 1, open = false): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  // closed parts start and stop on the axis. A limb between two ball joints is left open: a flat
  // cap there would catch the light as a ring, and the balls hide its ends anyway
  const body = profile.map(([t, r]) => new THREE.Vector2(r, t * len));
  const pts = open ? body : [new THREE.Vector2(0, 0), ...body, new THREE.Vector2(0, len)];
  const g = new THREE.LatheGeometry(pts, SEG);
  g.scale(sx, 1, sz);
  const dir = B.clone().sub(A).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate(A.x, A.y, A.z);
  return g;
}

function ball(at: P, r: number, s: P = [1, 1, 1]): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, SEG, 12);
  g.scale(...s);
  g.translate(...at);
  return g;
}

/** the figure for a height of 1: the caller scales it to the person's height */
export function mannequinGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // head: a smooth egg, a little deeper than wide, chin forward; the neck under it
    turned([0, 0.872, -0.004], [0, 0.998, 0.004], [[0.04, 0.028], [0.18, 0.043], [0.42, 0.053], [0.65, 0.054], [0.85, 0.045], [0.96, 0.026]], 0.92, 1.08),
    turned([0, 0.82, 0.002], [0, 0.89, 0], [[0, 0.03], [0.4, 0.023], [1, 0.022]]),
    // torso: hips, waist, chest, shoulders, as one turned body, flattened front to back
    turned([0, 0.485, 0], [0, 0.842, 0.004], [
      [0.0, 0.05], [0.07, 0.083], [0.16, 0.094], [0.3, 0.078], [0.4, 0.074],
      [0.55, 0.082], [0.7, 0.092], [0.83, 0.09], [0.93, 0.07], [0.99, 0.034],
    ], 1.3, 0.68),
  ];
  for (const s of [-1, 1]) {
    // arms hang a little out from the body, the forearm a touch forward
    const shoulder: P = [s * 0.118, 0.808, 0.004];
    const elbow: P = [s * 0.138, 0.628, 0.012];
    const wrist: P = [s * 0.142, 0.47, -0.012];
    const fingertip: P = [s * 0.138, 0.385, -0.018];
    parts.push(
      ball(shoulder, 0.032),
      turned(shoulder, elbow, [[0.05, 0.03], [0.3, 0.031], [0.8, 0.024], [1, 0.021]], 1, 1, true),
      ball(elbow, 0.022),
      turned(elbow, wrist, [[0, 0.021], [0.25, 0.024], [0.85, 0.017], [1, 0.015]], 1, 1, true),
      ball(wrist, 0.016),
      // the hand: a flat paddle, its narrow side forward, its root inside the wrist ball
      turned(wrist, fingertip, [[0, 0.013], [0.4, 0.024], [0.8, 0.019], [1, 0.008]], 0.48, 1),
    );
    // legs: hip ball, thigh, knee, shin with a calf, ankle, foot pointing at the wall
    const hip: P = [s * 0.056, 0.49, 0];
    const knee: P = [s * 0.054, 0.285, -0.004];
    const ankle: P = [s * 0.052, 0.05, 0.006];
    parts.push(
      ball(hip, 0.052, [1, 1, 0.9]),
      turned(hip, knee, [[0, 0.05], [0.3, 0.05], [0.8, 0.036], [1, 0.032]], 1, 1, true),
      ball(knee, 0.033),
      turned(knee, ankle, [[0, 0.032], [0.22, 0.039], [0.5, 0.03], [0.9, 0.021], [1, 0.02]], 1, 1, true),
      ball(ankle, 0.022),
      // the foot: a rounded heel, flattened top to bottom (the section's z is up once turned)
      turned([s * 0.052, 0.022, 0.03], [s * 0.054, 0.02, -0.12], [[0.01, 0.014], [0.08, 0.024], [0.3, 0.03], [0.75, 0.027], [1, 0.012]], 1, 0.62),
    );
  }
  // one buffer, one draw call; each part keeps its own normals, so the joints stay crisp
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}
