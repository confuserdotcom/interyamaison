"use client";

import { MeshReflectorMaterial } from "@react-three/drei";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FRAME_DEPTH, FRAME_WIDTH, type MirrorSpec, offset, outline } from "@/lib/mirror";
import { REST, nudge, pendulumLength, step } from "@/lib/pendulum";
import type { Pt } from "@/lib/sketch";
import type { FrameId, GlassId } from "@/lib/site";

const FRAME: Record<FrameId, { color: string; metalness: number; roughness: number }> = {
  brass: { color: "#b8935a", metalness: 1, roughness: 0.32 },
  oak: { color: "#c9a77c", metalness: 0, roughness: 0.7 },
  walnut: { color: "#6f4a33", metalness: 0, roughness: 0.62 },
  black: { color: "#1f1c1a", metalness: 0.7, roughness: 0.45 },
};
const TINT: Record<GlassId, string> = { clear: "#ffffff", bronze: "#e0b98c", smoked: "#8f8a86" };

const LEAN = (7 * Math.PI) / 180;
const HALO = [
  { d: 0.03, opacity: 0.6 },
  { d: 0.07, opacity: 0.32 },
  { d: 0.12, opacity: 0.17 },
  { d: 0.19, opacity: 0.08 },
];

const toShape = (pts: Pt[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));

/** Where the mirror sits: its bottom edge height and its distance from the wall. */
export function placement(spec: MirrorSpec) {
  const h = spec.height / 100;
  if (spec.mount === "floor") return { base: 0.012, z: h * Math.sin(LEAN) + 0.012, lean: -LEAN };
  // hung at eye level, or higher if the mirror is tall
  return { base: Math.max(1.45 - h / 2, 0.3), z: 0.014, lean: 0 };
}

export function MirrorModel({ spec, steam }: { spec: MirrorSpec; steam: boolean }) {
  const h = spec.height / 100;
  const pivot = useRef<THREE.Group>(null);
  const mist = useRef<THREE.MeshBasicMaterial>(null);
  const swing = useRef(REST);

  const geo = useMemo(() => {
    const o = outline(spec.shape, spec.width, spec.height);
    const ring = toShape(offset(o, FRAME_WIDTH));
    ring.holes.push(new THREE.Path(offset(o, -0.002).map(([x, y]) => new THREE.Vector2(x, y))));
    return {
      glass: new THREE.ShapeGeometry(toShape(o)),
      frame: new THREE.ExtrudeGeometry(ring, { depth: FRAME_DEPTH, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }),
      halos: HALO.map(({ d }) => new THREE.ShapeGeometry(toShape(offset(o, d)))),
    };
  }, [spec.shape, spec.width, spec.height]);

  useEffect(() => () => {
    geo.glass.dispose();
    geo.frame.dispose();
    geo.halos.forEach((g) => g.dispose());
  }, [geo]);

  // a floor mirror rests against the wall: it does not swing
  useEffect(() => { if (spec.mount === "floor") swing.current = REST; }, [spec.mount]);

  const misty = steam && !spec.antifog;

  useFrame((_, dt) => {
    const t = Math.min(dt, 0.05);
    if (spec.mount === "wall") swing.current = step(swing.current, pendulumLength(h), t);
    if (pivot.current) pivot.current.rotation.z = swing.current.angle;
    if (mist.current) {
      // steam builds slowly and clears fast
      const target = misty ? 0.72 : 0;
      mist.current.opacity += (target - mist.current.opacity) * Math.min(1, t * (misty ? 1.2 : 4));
      mist.current.visible = mist.current.opacity > 0.005;
    }
  });

  const push = (e: ThreeEvent<MouseEvent>) => {
    if (spec.mount !== "wall") return;
    e.stopPropagation();
    // pushing the right side sends the bottom to the left, and back
    const side = e.point.x >= 0 ? -1 : 1;
    swing.current = nudge(swing.current, side * 0.3);
  };

  const { base, z, lean } = placement(spec);
  const frame = FRAME[spec.frame];
  const glassZ = FRAME_DEPTH * 0.55;

  return (
    <group position={[0, base, z]} rotation={[lean, 0, 0]}>
      <group ref={pivot} position={[0, h, 0]}>
        <group position={[0, -h / 2, 0]} onClick={push}>
          {spec.led &&
            geo.halos.map((g, i) => (
              <mesh key={i} geometry={g} position={[0, 0, -0.008 + i * 0.0006]} renderOrder={-1}>
                <meshBasicMaterial color="#ffd9a3" transparent opacity={HALO[i].opacity} depthWrite={false} toneMapped={false} />
              </mesh>
            ))}
          <mesh geometry={geo.frame} castShadow>
            <meshStandardMaterial {...frame} />
          </mesh>

          <mesh geometry={geo.glass} position={[0, 0, glassZ]}>
            <MeshReflectorMaterial
              resolution={1024} mirror={1} mixStrength={1} mixBlur={0} blur={0}
              color={TINT[spec.glass]} metalness={0} roughness={1}
            />
          </mesh>

          <mesh geometry={geo.glass} position={[0, 0, glassZ + 0.0015]}>
            <meshBasicMaterial ref={mist} color="#f4f6f7" transparent opacity={0} depthWrite={false} visible={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
