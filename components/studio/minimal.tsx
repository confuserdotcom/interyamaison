"use client";

import { useContext } from "react";
import * as THREE from "three";
import { Box, Cyl, LightCtx, type SetProps, Soft, Table, WithSet, hot, useRoomSize, type V3 } from "./rooms";
import type { RoomId } from "@/lib/rooms";

/**
 * The Minimal style. The room's shell gets what is drawn here so it follows the wall the buyer
 * types: one large unframed canvas on the left wall, and a slim black floor lamp with an opal
 * globe that glows in the evening. The furniture is the baked set
 * (scripts/rooms/layouts/living-minimal.json); until it lands, a few plain shapes stand in.
 */

const STONE = "#d6cdbd";
const LINEN = "#e6dfd3";
const STEEL = "#151515";
const CANVAS = "#ece7de";
const OCHRE = "#b59a74";

/** The walls' Minimal dress. */
export function MinimalShell({ room = "living" }: { room?: RoomId }) {
  return (
    <group>
      <WallCanvas bed={room === "bedroom"} />
      <GlobeLamp at={[2.25, 0, 4.8]} />
    </group>
  );
}

/**
 * A large canvas on the left wall, unframed and a little proud of it: off-white with a block of
 * ochre in its lower half, the way a colour-field painting sits. Shrinks with a short wall or a
 * low ceiling, and goes without on a wall too small for it. In the bedroom it hangs landscape over
 * the bed's head, above the headboard.
 */
function WallCanvas({ bed }: { bed: boolean }) {
  const { W, H, D } = useRoomSize();
  const w = bed ? Math.min(1.5, D - 2.2) : Math.min(1.2, D - 2.2);
  const h = bed ? Math.min(0.8, H - 1.65) : Math.min(1.5, H - 1.2);
  if (w < 0.5 || h < (bed ? 0.4 : 0.6)) return null;
  const x = -W / 2 + 0.025;
  const cz = bed ? Math.min(3.4, D - 0.6 - w / 2) : Math.min(2.6, D - 1.2 - w / 2);
  const cy = bed ? Math.min(1.25 + h / 2 + 0.1, H - 0.3 - h / 2) : Math.min(1.55, H - 0.35 - h / 2);
  return (
    <group position={[x, cy, cz]} rotation={[0, Math.PI / 2, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, 0.035]} />
        <meshStandardMaterial color={CANVAS} roughness={0.95} />
      </mesh>
      <mesh position={[0, -h * 0.16, 0.0185]}>
        <planeGeometry args={[w * 0.7, h * 0.42]} />
        <meshStandardMaterial color={OCHRE} roughness={1} />
      </mesh>
    </group>
  );
}

const GLOBE = new THREE.SphereGeometry(0.15, 24, 16);

/**
 * A floor lamp: a black disc base, a thin black pole, and an opal globe on top, which glows with
 * a light of its own once the lamps are on (LightCtx). Kept inside a narrow room.
 */
function GlobeLamp({ at }: { at: V3 }) {
  const [x, , z] = at;
  const { W, D } = useRoomSize();
  const { lamps } = useContext(LightCtx).day;
  const lit = lamps > 0.05;
  const px = Math.min(x, W / 2 - 0.3), pz = Math.min(z, D - 0.3);
  const pole = 1.45, gy = pole + 0.15;
  return (
    <group>
      <Cyl at={[px, 0.01, pz]} r={0.15} h={0.02} color={STEEL} rough={0.5} metal={0.6} />
      <Cyl at={[px, pole / 2 + 0.02, pz]} r={0.01} h={pole} color={STEEL} rough={0.5} metal={0.6} />
      <mesh geometry={GLOBE} position={[px, gy, pz]}>
        {lit
          ? <meshBasicMaterial color={hot("#fff2dc", 0.8 + 1.6 * lamps)} toneMapped={false} />
          : <meshStandardMaterial color="#f4f1ec" roughness={0.35} emissive="#fff6e8" emissiveIntensity={0.1} />}
      </mesh>
      {lit && <pointLight position={[px, gy, pz]} color="#ffdcae" intensity={1.8 * lamps} distance={0} decay={2} />}
    </group>
  );
}

/** The living room as Minimal: plain shapes at once, then the set (layouts/living-minimal.json) fades in over them. */
export function MinimalLiving(props: SetProps) {
  return (
    <WithSet
      {...props}
      code={
        <>
          <Table at={[0, 0, 0.21]} size={[1.3, 0.84, 0.38]} color={STONE} />
          {/* the square-armed sofa, facing the mirror */}
          <Box at={[0.6, 0.03, 4.65]} size={[2.2, 0.06, 0.85]} color={STEEL} />
          <Soft at={[0.6, 0.18, 4.65]} size={[2.3, 0.24, 0.95]} color={LINEN} r={0.03} />
          <Soft at={[0.6, 0.48, 5.03]} size={[2.3, 0.4, 0.18]} color={LINEN} r={0.04} />
          <Box at={[0.5, 0.005, 3.6]} size={[2.8, 0.01, 2.0]} color="#ddd5c8" rough={1} />
          <Cyl at={[0.6, 0.41, 3.4]} r={0.45} h={0.03} color="#cfcac2" rough={0.3} />
          <Cyl at={[0.6, 0.2, 3.4]} r={0.03} h={0.4} color={STEEL} />
        </>
      }
    />
  );
}
