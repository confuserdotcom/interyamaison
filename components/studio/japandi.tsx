"use client";

import { useContext, useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Box, Cyl, LightCtx, type SetProps, Soft, Table, WithSet, boxes, hot, useRoomSize, type V3 } from "./rooms";
import type { RoomId } from "@/lib/rooms";

/**
 * The Japandi style. The room's shell gets what is drawn here so it follows the wall the buyer
 * types: shoji screens either side of the window, a wall of vertical oak slats, and two akari
 * paper lights (a pendant over the low table, a floor lamp by the window) that glow in the
 * evening. The furniture is the baked set (scripts/rooms/layouts/living-japandi.json); until
 * it lands, a few plain shapes stand in.
 */

type Win = { at: [number, number]; size: [number, number] };

const OAK = "#c8a77c";
const OAK_DARK = "#4a3a2c";
const PAPER = "#f2ebdd";
const LINEN = "#c7bba6";
const CHARCOAL = "#5c5650";
/** the window frame's width (rooms.tsx Shell) */
const FRAME = 0.07;
/** the slat wall: a slat, the gap between two, and the panel's widest */
const SLAT = 0.035;
const SLAT_GAP = 0.018;
const SLAT_PANEL = 1.6;

/** The walls' Japandi dress. `win` is the window as Shell placed it. */
export function JapandiShell({ win, room = "living" }: { win: Win; room?: RoomId }) {
  const { H } = useRoomSize();
  const bed = room === "bedroom";
  return (
    <group>
      <Shoji win={win} />
      {/* in the bedroom the slats frame the bed's head, and the floor lantern leaves its side for the far corner */}
      <SlatWall at={bed ? 3.4 : 3.0} />
      <Akari at={[0.7, H - 0.85, 3.35]} />
      <AkariFloor at={bed ? [2.3, 0, 4.7] : [-2.35, 0, 4.6]} />
    </group>
  );
}

/**
 * Two shoji screens slid open either side of the window: an oak frame round a kumiko grid
 * (three across, six up), with washi paper behind it. A side with no room for its screen (a
 * narrow wall) goes without.
 */
function Shoji({ win }: { win: Win }) {
  const { W, D } = useRoomSize();
  const { grid, paper } = useMemo(() => {
    const [wx, wy] = win.at, [ww, wh] = win.size;
    const pw = Math.min(ww / 2, 0.8), ph = wh + 2 * FRAME + 0.1;
    const list: [V3, V3][] = [];
    const panes: { x: number; w: number; h: number }[] = [];
    const z = D - 0.04, frame = 0.035, bar = 0.012;
    for (const side of [-1, 1]) {
      const cx = wx + side * (ww / 2 + FRAME + 0.02 + pw / 2);
      if (Math.abs(cx) + pw / 2 > W / 2 - 0.05) continue;
      list.push(
        [[cx, wy + ph / 2 - frame / 2, z], [pw, frame, 0.03]],
        [[cx, wy - ph / 2 + frame / 2, z], [pw, frame, 0.03]],
        [[cx - pw / 2 + frame / 2, wy, z], [frame, ph, 0.03]],
        [[cx + pw / 2 - frame / 2, wy, z], [frame, ph, 0.03]],
      );
      const iw = pw - 2 * frame, ih = ph - 2 * frame;
      for (let i = 1; i < 3; i++) list.push([[cx - iw / 2 + (i * iw) / 3, wy, z], [bar, ih, 0.018]]);
      for (let j = 1; j < 6; j++) list.push([[cx, wy - ih / 2 + (j * ih) / 6, z], [iw, bar, 0.018]]);
      panes.push({ x: cx, w: iw, h: ih });
    }
    return { grid: list.length ? boxes(list) : null, paper: panes };
  }, [win, W, D]);
  useEffect(() => () => grid?.dispose(), [grid]);
  if (!grid) return null;
  const [, wy] = win.at;
  return (
    <group>
      <mesh geometry={grid} castShadow receiveShadow>
        <meshStandardMaterial color={OAK} roughness={0.6} />
      </mesh>
      {paper.map((p, i) => (
        <mesh key={i} position={[p.x, wy, D - 0.025]} rotation={[0, Math.PI, 0]} receiveShadow>
          <planeGeometry args={[p.w, p.h]} />
          <meshStandardMaterial color={PAPER} roughness={1} emissive="#fff4e0" emissiveIntensity={0.12} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Vertical oak slats on the left wall, floor to a little under the ceiling, over a dark
 * backing so the gaps read; centred along the wall and as wide as the wall allows.
 */
function SlatWall({ at }: { at: number }) {
  const { W, H, D } = useRoomSize();
  const { geo, span, cz, top } = useMemo(() => {
    const span = Math.min(SLAT_PANEL, D - 1.6);
    const top = H - 0.25, cz = Math.min(D - 0.8 - span / 2, at);
    const n = Math.floor((span + SLAT_GAP) / (SLAT + SLAT_GAP));
    const used = n * (SLAT + SLAT_GAP) - SLAT_GAP;
    const x = -W / 2 + 0.03;
    const list: [V3, V3][] = Array.from({ length: n }, (_, i): [V3, V3] =>
      [[x, top / 2, cz - used / 2 + SLAT / 2 + i * (SLAT + SLAT_GAP)], [0.03, top, SLAT]]);
    return { geo: span > 0.4 && n > 2 ? boxes(list) : null, span: used, cz, top };
  }, [W, H, D, at]);
  useEffect(() => () => geo?.dispose(), [geo]);
  if (!geo) return null;
  return (
    <group>
      <mesh position={[-W / 2 + 0.008, top / 2, cz]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[span + 0.02, top]} />
        <meshStandardMaterial color={OAK_DARK} roughness={0.9} />
      </mesh>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial color={OAK} roughness={0.55} />
      </mesh>
    </group>
  );
}

/** the paper glowing once the lamps are on (LightCtx), matte washi by day */
function Washi({ lit, lamps }: { lit: boolean; lamps: number }) {
  return lit
    ? <meshBasicMaterial color={hot("#ffe0ae", 0.7 + 1.8 * lamps)} toneMapped={false} side={THREE.DoubleSide} />
    : <meshStandardMaterial color={PAPER} roughness={1} emissive="#fff1d8" emissiveIntensity={0.08} side={THREE.DoubleSide} />;
}

const AKARI_SHADE = new THREE.SphereGeometry(0.28, 20, 14);
const AKARI_FLOOR = new THREE.CylinderGeometry(0.16, 0.16, 0.6, 20, 1, true);
/** the floor lamp's ribs: a bamboo hoop every 10 cm up the shade, one draw; made on first use (japandi.tsx and rooms.tsx import each other) */
let hoops: THREE.BufferGeometry | null = null;
const floorHoops = () => hoops ??= mergeGeometries(Array.from({ length: 7 }, (_, i) =>
  new THREE.TorusGeometry(0.162, 0.004, 4, 24).rotateX(Math.PI / 2).translate(0, -0.3 + i * 0.1, 0)))!;

/**
 * An akari pendant: a washi globe, a little squashed, on a cord, glowing with a light of its
 * own once the lamps are on. No shadow (a pendant in the sun's path blots what is under it).
 */
function Akari({ at }: { at: V3 }) {
  const [x, y, z] = at;
  const { H } = useRoomSize();
  const { lamps } = useContext(LightCtx).day;
  const lit = lamps > 0.05;
  const cord = H - (y + 0.24);
  return (
    <group>
      {cord > 0.02 && <Cyl at={[x, y + 0.24 + cord / 2, z]} r={0.004} h={cord} color="#2a2622" rough={0.8} />}
      <Cyl at={[x, y + 0.235, z]} r={0.035} h={0.02} color="#2a2622" rough={0.8} />
      <mesh geometry={AKARI_SHADE} position={[x, y, z]} scale={[1, 0.85, 1]}>
        <Washi lit={lit} lamps={lamps} />
      </mesh>
      {lit && <pointLight position={[x, y, z]} color="#ffd59a" intensity={2.4 * lamps} distance={0} decay={2} />}
    </group>
  );
}

/** An akari floor lamp: a washi cylinder ringed with bamboo hoops, on three thin oak legs. */
function AkariFloor({ at }: { at: V3 }) {
  const [x, , z] = at;
  const { W, D } = useRoomSize();
  const { lamps } = useContext(LightCtx).day;
  const lit = lamps > 0.05;
  // keep it inside a narrow room
  const px = Math.max(x, -W / 2 + 0.3), pz = Math.min(z, D - 0.3);
  const cy = 0.5 + 0.3;
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return <Box key={i} at={[px + Math.cos(a) * 0.12, 0.27, pz + Math.sin(a) * 0.12]} size={[0.018, 0.54, 0.018]} color={OAK} />;
      })}
      <mesh geometry={AKARI_FLOOR} position={[px, cy, pz]}>
        <Washi lit={lit} lamps={lamps} />
      </mesh>
      <mesh geometry={floorHoops()} position={[px, cy, pz]}>
        <meshStandardMaterial color="#9a8160" roughness={0.7} />
      </mesh>
      {lit && <pointLight position={[px, cy, pz]} color="#ffd59a" intensity={1.6 * lamps} distance={0} decay={2} />}
    </group>
  );
}

/** The living room as Japandi: plain shapes at once, then the set (layouts/living-japandi.json) fades in over them. */
export function JapandiLiving(props: SetProps) {
  return (
    <WithSet
      {...props}
      code={
        <>
          <Table at={[0, 0, 0.22]} size={[1.3, 0.84, 0.4]} color={OAK} />
          {/* the low sofa: oak plinth, linen seat and back, facing the mirror */}
          <Box at={[0.8, 0.13, 4.6]} size={[2.2, 0.1, 0.9]} color={OAK} />
          <Soft at={[0.8, 0.3, 4.55]} size={[2.16, 0.26, 0.84]} color={LINEN} r={0.05} />
          <Soft at={[0.8, 0.55, 4.95]} size={[2.16, 0.48, 0.18]} color={LINEN} r={0.06} />
          <Box at={[0.6, 0.004, 3.6]} size={[2.6, 0.008, 1.8]} color="#9e8661" rough={1} />
          <Box at={[0.7, 0.315, 3.35]} size={[1.1, 0.05, 0.6]} color={OAK} />
          <Box at={[0.7, 0.145, 3.35]} size={[0.9, 0.29, 0.4]} color={OAK} />
          <Soft at={[-0.3, 0.045, 3.0]} size={[0.6, 0.09, 0.6]} color={CHARCOAL} r={0.03} />
          <Soft at={[0.95, 0.045, 2.55]} size={[0.6, 0.09, 0.6]} color={CHARCOAL} r={0.03} />
        </>
      }
    />
  );
}
