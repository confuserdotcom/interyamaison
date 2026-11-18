"use client";

import { MeshReflectorMaterial } from "@react-three/drei";
import { bevelStrip } from "@/lib/bevel";
import { glowBand } from "@/lib/glow";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FRAME_DEPTH, FRAME_WIDTH, type MirrorSpec, type ToneId, offset, outline } from "@/lib/mirror";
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
export const TONE: Record<ToneId, string> = { warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff" };

const LEAN = (7 * Math.PI) / 180;
/** m: the frame opening is 2 mm inside the outline; the pane stops a little further in */
const PANE_INSET = 0.003;

/** A colour brighter than white, so the glow pass treats it as a light. */
const hot = (color: string, k: number) => new THREE.Color(color).multiplyScalar(k);

const v2 = (pts: Pt[]) => pts.map(([x, y]) => new THREE.Vector2(x, y));
const toShape = (pts: Pt[]) => new THREE.Shape(v2(pts));
/** The band between two outlines. */
const band = (outer: Pt[], inner: Pt[]) => {
  const s = toShape(outer);
  s.holes.push(new THREE.Path(v2(inner)));
  return new THREE.ShapeGeometry(s);
};

/** Where a mirror sits: its bottom edge height, its distance from the wall, its lean. */
export function placement(spec: MirrorSpec) {
  const h = spec.height / 100;
  if (spec.mount === "floor") return { base: 0.012, z: h * Math.sin(LEAN) + 0.03, lean: -LEAN };
  return { base: spec.y / 100, z: 0.02, lean: 0 };
}

export type Kick = { id: number; push: number };

type Props = {
  spec: MirrorSpec;
  /** centre, in metres from the middle of the wall */
  x: number;
  steam: boolean;
  evening: boolean;
  kick: Kick;
  resolution: number;
};

export function MirrorModel({ spec, x, steam, evening, kick, resolution }: Props) {
  const h = spec.height / 100;
  const pivot = useRef<THREE.Group>(null);
  const mist = useRef<THREE.MeshBasicMaterial>(null);
  const swing = useRef(REST);
  const framed = spec.frame !== "none";

  const geo = useMemo(() => {
    const o = outline(spec.shape, spec.width, spec.height);
    const ring = toShape(offset(o, FRAME_WIDTH[spec.thickness]));
    ring.holes.push(new THREE.Path(v2(offset(o, -0.002))));
    const extrude = { bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 };
    const visible = framed ? offset(o, -PANE_INSET) : o;
    const strip = bevelStrip(visible);
    const chamfer = new THREE.BufferGeometry();
    chamfer.setAttribute("position", new THREE.BufferAttribute(strip.positions, 3));
    chamfer.setIndex(strip.index);
    chamfer.computeVertexNormals();
    const g = glowBand(o);
    const halo = new THREE.BufferGeometry();
    halo.setAttribute("position", new THREE.BufferAttribute(g.positions, 3));
    halo.setAttribute("color", new THREE.BufferAttribute(Float32Array.from(Array.from(g.strength).flatMap((k) => [k, k, k])), 3));
    halo.setIndex(g.index);
    return {
      glass: new THREE.ShapeGeometry(toShape(o)),
      // the visible pane: in a frame it stops just inside the opening, so the
      // frame's inner wall never cuts through it (that showed as a dotted line)
      pane: new THREE.ShapeGeometry(toShape(visible)),
      // with a bevel, the flat face stops where the chamfer starts
      face: new THREE.ShapeGeometry(toShape(strip.inner)),
      chamfer,
      frame: new THREE.ExtrudeGeometry(ring, { ...extrude, depth: FRAME_DEPTH }),
      // a frameless mirror still has a body: the glass on its backing
      slab: new THREE.ExtrudeGeometry(toShape(o), { ...extrude, bevelSize: 0.0015, bevelThickness: 0.0015, depth: 0.012 }),
      ledGlow: band(offset(o, -0.018), offset(o, -0.064)),
      ledStrip: band(offset(o, -0.032), offset(o, -0.05)),
      halo,
    };
  }, [spec.shape, spec.width, spec.height, spec.thickness, framed]);

  useEffect(() => () => {
    for (const g of Object.values(geo)) if (g instanceof THREE.BufferGeometry) g.dispose();
  }, [geo]);

  // a floor mirror rests against the wall: it does not swing
  useEffect(() => { if (spec.mount === "floor") swing.current = REST; }, [spec.mount]);
  useEffect(() => { if (kick.id > 0) swing.current = nudge(swing.current, kick.push); }, [kick]);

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

  const { base, z, lean } = placement(spec);
  const glassZ = framed ? FRAME_DEPTH * 0.55 : 0.0145;
  const tone = TONE[spec.tone];
  const glow = evening ? 1 : 0.8;

  return (
    <group position={[x, base, z]} rotation={[lean, 0, 0]}>
      <group ref={pivot} position={[0, h, 0]}>
        <group position={[0, -h / 2, 0]}>
          {/* the light strip behind the glass washes the wall around the mirror, following its shape */}
          {spec.led === "back" && (
            <mesh geometry={geo.halo} position={[0, 0, -0.012]} renderOrder={-1}>
              <meshBasicMaterial
                color={hot(tone, evening ? 2 : 0.9)} vertexColors transparent blending={THREE.AdditiveBlending}
                depthWrite={false} toneMapped={false}
              />
            </mesh>
          )}

          {/* the backing board: nothing behind the mirror shows through it */}
          <mesh geometry={geo.glass} position={[0, 0, 0.001]}>
            <meshBasicMaterial color="#2a2622" />
          </mesh>

          {framed ? (
            <mesh geometry={geo.frame} castShadow>
              <meshStandardMaterial {...FRAME[spec.frame as FrameId]} />
            </mesh>
          ) : (
            <mesh geometry={geo.slab} castShadow>
              <meshStandardMaterial color="#b9c4c6" metalness={0.4} roughness={0.25} />
            </mesh>
          )}

          <mesh geometry={spec.bevel ? geo.face : geo.pane} position={[0, 0, glassZ]}>
            <MeshReflectorMaterial
              resolution={resolution} mirror={1} mixStrength={1} mixBlur={0} blur={0}
              color={TINT[spec.glass]} metalness={0} roughness={1}
            />
          </mesh>

          {/* the chamfer: the glass drops towards its edge and catches the light at an angle */}
          {spec.bevel && (
            <mesh geometry={geo.chamfer} position={[0, 0, glassZ]}>
              <meshStandardMaterial color={TINT[spec.glass]} metalness={1} roughness={0.06} envMapIntensity={1.6} />
            </mesh>
          )}

          {spec.led === "front" && (
            <group position={[0, 0, glassZ + 0.001]}>
              <mesh geometry={geo.ledGlow}>
                <meshBasicMaterial color={hot(tone, 1.2)} transparent opacity={0.35 * glow} depthWrite={false} toneMapped={false} />
              </mesh>
              <mesh geometry={geo.ledStrip}>
                <meshBasicMaterial color={hot(tone, 3.4 * glow)} toneMapped={false} />
              </mesh>
            </group>
          )}

          <mesh geometry={geo.pane} position={[0, 0, glassZ + 0.0016]}>
            <meshBasicMaterial ref={mist} color="#f4f6f7" transparent opacity={0} depthWrite={false} visible={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

