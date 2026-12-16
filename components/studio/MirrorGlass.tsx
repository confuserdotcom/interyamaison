"use client";

import { MeshReflectorMaterial as ReflectorImpl } from "@react-three/drei/materials/MeshReflectorMaterial";
import { type ThreeElement, extend, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { type Glass, reflections } from "./lightPhoto";

extend({ ReflectorImpl });
declare module "@react-three/fiber" {
  interface ThreeElements { reflectorImpl: ThreeElement<typeof ReflectorImpl> }
}

const makeKit = () => ({
  plane: new THREE.Plane(), normal: new THREE.Vector3(), mirrorAt: new THREE.Vector3(), eyeAt: new THREE.Vector3(),
  rotation: new THREE.Matrix4(), lookAt: new THREE.Vector3(), clip: new THREE.Vector4(), view: new THREE.Vector3(),
  target: new THREE.Vector3(), q: new THREE.Vector4(), textureMatrix: new THREE.Matrix4(), virtual: new THREE.PerspectiveCamera(),
  glassPlane: new THREE.Plane(), box: new THREE.Box3(), corner: new THREE.Vector3(), hidden: [] as THREE.Object3D[],
});

/**
 * Hides, for the reflection pass, every plain mesh lying wholly behind the glass's plane (the wall
 * it hangs on, the measuring lines, a shelf beside it): the tilted near plane drops all of their
 * pixels anyway, but each would still cost a draw call. People and instanced meshes are left
 * drawn: their geometry's box does not say where they are. Put back with `show`.
 */
function hideBehind(k: ReturnType<typeof makeKit>, scene: THREE.Object3D, glass: THREE.Object3D) {
  const { glassPlane: plane, box, corner, hidden } = k;
  const n = plane.normal;
  scene.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o === glass || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox!).applyMatrix4(o.matrixWorld);
    // the box's corner furthest out in front of the glass
    corner.set(n.x > 0 ? box.max.x : box.min.x, n.y > 0 ? box.max.y : box.min.y, n.z > 0 ? box.max.z : box.min.z);
    if (plane.distanceToPoint(corner) < 0) { o.visible = false; hidden.push(o); }
  });
}
const show = (k: ReturnType<typeof makeKit>) => {
  for (const o of k.hidden) o.visible = true;
  k.hidden.length = 0;
};

/** draws the room from the mirrored camera into `fbo`, with the glass and what lies behind it hidden */
function draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, mesh: THREE.Object3D, k: ReturnType<typeof makeKit>, fbo: THREE.WebGLRenderTarget) {
  mesh.visible = false;
  scene.updateMatrixWorld();
  hideBehind(k, scene, mesh);
  const xr = gl.xr.enabled, shadows = gl.shadowMap.autoUpdate;
  gl.xr.enabled = false;
  gl.shadowMap.autoUpdate = false;
  gl.setRenderTarget(fbo);
  gl.state.buffers.depth.setMask(true);
  if (!gl.autoClear) gl.clear();
  gl.render(scene, k.virtual);
  gl.xr.enabled = xr;
  gl.shadowMap.autoUpdate = shadows;
  gl.setRenderTarget(null);
  show(k);
  mesh.visible = true;
}

/** after the camera's last move, how long until the held reflection is drawn again, ms */
const SETTLE_MS = 160;

/**
 * The mirror's glass: a sharp reflection of the room, drawn from the mirrored camera into a
 * texture. It is drei's MeshReflectorMaterial reduced to what a mirror needs (no blur, no depth,
 * no distortion), with one thing drei cannot do: `hold`. On the lowest quality step
 * (lib/quality.ts `reflectStatic`) the reflection is not redrawn while the camera moves; the last
 * one stays on the glass, and it is drawn again once the camera has stopped. Redrawing it costs a
 * second pass over the whole room, about 50 draw calls per frame of an orbit (CON-114).
 */
export function MirrorGlass({ resolution, color, hold = false }: { resolution: number; color: string; hold?: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const material = useRef<ReflectorImpl>(null);
  // the mirrored camera and its working values, made on the first frame and reused after
  const kit = useRef<ReturnType<typeof makeKit> | null>(null);
  const fbo = useMemo(() => {
    const t = new THREE.WebGLRenderTarget(resolution, resolution, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType });
    t.depthBuffer = true;
    return t;
  }, [resolution]);
  useEffect(() => () => fbo.dispose(), [fbo]);
  // the glass can be drawn before its first reflection (facing away, a picture taken at once):
  // its projection must exist from the start, or three uploads an empty matrix
  useLayoutEffect(() => {
    if (material.current) material.current.textureMatrix = (kit.current ??= makeKit()).textureMatrix;
  }, []);
  // what the camera was at the last frame, whether a reflection has been drawn yet, the pending redraw
  const seen = useRef({ at: new THREE.Vector3(NaN, NaN, NaN), turn: new THREE.Quaternion(), drawn: false, timer: 0 });
  useEffect(() => {
    const s = seen.current;
    s.drawn = false;
    return () => window.clearTimeout(s.timer);
  }, [fbo, hold]);

  /** places the mirrored camera and the texture's projection; false when the glass faces away */
  const aim = (k: ReturnType<typeof makeKit>, mesh: THREE.Object3D, camera: THREE.Camera) => {
    const { plane, normal, mirrorAt, eyeAt, rotation, lookAt, clip, view, target, q, textureMatrix, virtual } = k;
    mirrorAt.setFromMatrixPosition(mesh.matrixWorld);
    eyeAt.setFromMatrixPosition(camera.matrixWorld);
    rotation.extractRotation(mesh.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(rotation);
    view.subVectors(mirrorAt, eyeAt);
    if (view.dot(normal) > 0) return false;
    k.glassPlane.setFromNormalAndCoplanarPoint(normal, mirrorAt);
    view.reflect(normal).negate().add(mirrorAt);
    rotation.extractRotation(camera.matrixWorld);
    lookAt.set(0, 0, -1).applyMatrix4(rotation).add(eyeAt);
    target.subVectors(mirrorAt, lookAt).reflect(normal).negate().add(mirrorAt);
    virtual.position.copy(view);
    virtual.up.set(0, 1, 0).applyMatrix4(rotation).reflect(normal);
    virtual.lookAt(target);
    virtual.far = (camera as THREE.PerspectiveCamera).far;
    virtual.updateMatrixWorld();
    virtual.projectionMatrix.copy(camera.projectionMatrix);
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse).multiply(mesh.matrixWorld);
    // the near plane is tilted onto the glass, so nothing behind the mirror shows in it (Lengyel, oblique clipping)
    plane.setFromNormalAndCoplanarPoint(normal, mirrorAt).applyMatrix4(virtual.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = virtual.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    return true;
  };

  useFrame(({ gl, scene, camera }) => {
    const m = material.current;
    const mesh = m && (m as unknown as { __r3f?: { parent?: { object?: THREE.Object3D } } }).__r3f?.parent?.object;
    if (!mesh) return;
    const s = seen.current;
    const moved = !s.at.equals(camera.position) || !s.turn.equals(camera.quaternion);
    s.at.copy(camera.position);
    s.turn.copy(camera.quaternion);
    if (hold && moved && s.drawn) {
      // keep the last reflection; draw it again once the camera has been still a moment
      window.clearTimeout(s.timer);
      s.timer = window.setTimeout(() => invalidate(), SETTLE_MS);
      return;
    }
    const k = (kit.current ??= makeKit());
    if (!aim(k, mesh, camera)) return;
    m.textureMatrix = k.textureMatrix;
    draw(gl, scene, mesh, k, fbo);
    s.drawn = true;
  });

  // the many-light photo changes the light between two drawings: it asks for the reflection itself
  const get = useThree((s) => s.get);
  useEffect(() => {
    const mesh = () => (material.current as unknown as { __r3f?: { parent?: { object?: THREE.Mesh } } } | null)?.__r3f?.parent?.object ?? null;
    const glass: Glass = {
      mesh, texture: fbo.texture, color,
      matrix: () => (kit.current ??= makeKit()).textureMatrix,
      redraw: () => {
        const { gl, scene, camera } = get(), m = mesh();
        if (m && aim((kit.current ??= makeKit()), m, camera)) draw(gl, scene, m, kit.current, fbo);
      },
    };
    reflections.add(glass);
    return () => { reflections.delete(glass); };
  }, [get, fbo, color]);

  return (
    <reflectorImpl
      ref={material}
      mirror={1} mixStrength={1} mixBlur={0} mixContrast={1} hasBlur={false}
      tDiffuse={fbo.texture} tDiffuseBlur={fbo.texture}
      color={color} metalness={0} roughness={1}
    />
  );
}
