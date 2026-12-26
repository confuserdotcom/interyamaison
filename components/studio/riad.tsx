"use client";

import { useContext, useEffect, useMemo } from "react";
import * as THREE from "three";
import { SHUTTER_GAP, WINDOW_FRAME as FRAME, shutterWidth } from "@/lib/farWall";
import { useShellScan } from "./materials";
import { Box, Cyl, LightCtx, Plant, type SetProps, Soft, Table, WithSet, boxes, hot, useRoomSize, useSurface, type V3 } from "./rooms";

/**
 * The Riad style. The room's shell gets what a riad's walls have, drawn here so it follows the
 * wall the buyer types: a zellige wainscot, a carved cedar frieze under the ceiling, mashrabiya
 * shutters either side of the window and two brass lanterns that light the evening. The
 * furniture is the baked set (scripts/rooms/layouts/living-riad.json); until it lands, a few
 * plain shapes stand in.
 */

type Win = { at: [number, number]; size: [number, number] };

const ZELLIGE = "#3f7a73";
const ZELLIGE_CAP = "#e6d6b4";
const CEDAR = "#6b4126";
const BRASS = "#c09a5b";
/** the wainscot's height, if the wall is tall enough; a zellige tile is 10 cm */
const WAINSCOT = 1.0;
const TILE = 0.8;
/** the carved frieze's height, and the metres one carving covers */
const FRIEZE = 0.28;
const CARVING = 0.24;

/** one zellige panel on a wall: a w x h plane whose bottom-left corner is at (x0, 0) along the wall */
function Zellige({ w, h, at, ry }: { w: number; h: number; at: V3; ry: number }) {
  const maps = useSurface("zellige", w, h, TILE);
  return (
    <mesh position={at} rotation={[0, ry, 0]} receiveShadow>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color={ZELLIGE} {...maps} roughness={1} normalScale={new THREE.Vector2(0.5, 0.5)} />
    </mesh>
  );
}

/** A plane of carved cedar, the scan once it is here (public/materials/cedar-*), flat cedar until then. */
function Cedar({ w, h, at, ry }: { w: number; h: number; at: V3; ry: number }) {
  const scan = useShellScan("cedar", w / CARVING, h / CARVING);
  return (
    <mesh position={at} rotation={[0, ry, 0]} receiveShadow>
      <planeGeometry args={[w, h]} />
      {scan
        ? <meshStandardMaterial key="scan" color="#ffffff" {...scan} roughness={1} normalScale={new THREE.Vector2(1.2, 1.2)} />
        : <meshStandardMaterial key="flat" color={CEDAR} roughness={0.7} />}
    </mesh>
  );
}

/** The walls' riad dress: wainscot, frieze and the window's shutters. `win` is the window as Shell placed it. */
export function RiadShell({ win }: { win: Win }) {
  const { W, H, D } = useRoomSize();
  const [wx, wy] = win.at, [ww, wh] = win.size;
  const sill = wy - wh / 2 - FRAME;
  const top = wy + wh / 2 + FRAME;
  const zh = Math.min(WAINSCOT, H * 0.4);
  // the frieze sits under the cornice (7 cm) and clears the window's frame
  const fh = Math.min(FRIEZE, H - 0.07 - top - 0.03);
  const fy = H - 0.07 - fh / 2;
  const e = 0.004;

  // the far wall's wainscot goes round the window: left of it, right of it, and under the sill
  const far = useMemo(() => {
    const parts: { w: number; h: number; x: number }[] = [];
    const left = wx - ww / 2 - FRAME, right = wx + ww / 2 + FRAME;
    if (left + W / 2 > 0.02) parts.push({ w: left + W / 2, h: zh, x: (-W / 2 + left) / 2 });
    if (W / 2 - right > 0.02) parts.push({ w: W / 2 - right, h: zh, x: (right + W / 2) / 2 });
    const under = Math.min(zh, sill - 0.04);
    if (under > 0.05) parts.push({ w: right - left, h: under, x: wx });
    return parts;
  }, [wx, ww, W, zh, sill]);

  // a cap along the wainscot's top, and a moulding under the frieze, as one draw
  const trim = useMemo(() => {
    const list: [V3, V3][] = [
      [[0, zh, 0.012], [W, 0.035, 0.024]],
      [[-W / 2 + 0.012, zh, D / 2], [0.024, 0.035, D]],
      [[W / 2 - 0.012, zh, D / 2], [0.024, 0.035, D]],
    ];
    for (const p of far) list.push([[p.x, p.h, D - 0.012], [p.w, 0.035, 0.024]]);
    return boxes(list);
  }, [W, D, zh, far]);
  useEffect(() => () => trim.dispose(), [trim]);

  const moulding = useMemo(() => {
    if (fh < 0.1) return null;
    const y = H - 0.07 - fh - 0.015;
    return boxes([
      [[0, y, 0.02], [W, 0.03, 0.04]],
      [[0, y, D - 0.02], [W, 0.03, 0.04]],
      [[-W / 2 + 0.02, y, D / 2], [0.04, 0.03, D]],
      [[W / 2 - 0.02, y, D / 2], [0.04, 0.03, D]],
    ]);
  }, [W, H, D, fh]);
  useEffect(() => () => moulding?.dispose(), [moulding]);

  return (
    <group>
      <Zellige w={W} h={zh} at={[0, zh / 2, e]} ry={0} />
      <Zellige w={D} h={zh} at={[-W / 2 + e, zh / 2, D / 2]} ry={Math.PI / 2} />
      <Zellige w={D} h={zh} at={[W / 2 - e, zh / 2, D / 2]} ry={-Math.PI / 2} />
      {far.map((p, i) => <Zellige key={i} w={p.w} h={p.h} at={[p.x, p.h / 2, D - e]} ry={Math.PI} />)}
      <mesh geometry={trim} receiveShadow>
        <meshStandardMaterial color={ZELLIGE_CAP} roughness={0.35} />
      </mesh>

      {moulding && (
        <>
          <Cedar w={W} h={fh} at={[0, fy, e]} ry={0} />
          <Cedar w={D} h={fh} at={[-W / 2 + e, fy, D / 2]} ry={Math.PI / 2} />
          <Cedar w={D} h={fh} at={[W / 2 - e, fy, D / 2]} ry={-Math.PI / 2} />
          <Cedar w={W} h={fh} at={[0, fy, D - e]} ry={Math.PI} />
          <mesh geometry={moulding} castShadow receiveShadow>
            <meshStandardMaterial color={CEDAR} roughness={0.6} />
          </mesh>
        </>
      )}

      <Mashrabiya win={win} />
      <Lantern at={[-0.3, H - 0.75, 3.1]} />
      <Lantern at={[1.5, H - 0.95, 3.7]} />
    </group>
  );
}

/**
 * Two cedar lattice shutters folded back either side of the window: a frame, a grid of thin
 * bars and a turned bead where they cross, all one draw. A side with no room for its shutter
 * (a narrow wall) goes without.
 */
function Mashrabiya({ win }: { win: Win }) {
  const { W, D } = useRoomSize();
  const geo = useMemo(() => {
    const [wx, wy] = win.at, [ww, wh] = win.size;
    const pw = shutterWidth(ww), ph = wh + 2 * FRAME;
    const list: [V3, V3][] = [];
    const z = D - 0.035, bar = 0.014, step = 0.075, frame = 0.04;
    for (const side of [-1, 1]) {
      const cx = wx + side * (ww / 2 + FRAME + SHUTTER_GAP + pw / 2);
      if (Math.abs(cx) + pw / 2 > W / 2 - 0.05) continue;
      list.push(
        [[cx, wy + ph / 2 - frame / 2, z], [pw, frame, 0.035]],
        [[cx, wy - ph / 2 + frame / 2, z], [pw, frame, 0.035]],
        [[cx - pw / 2 + frame / 2, wy, z], [frame, ph, 0.035]],
        [[cx + pw / 2 - frame / 2, wy, z], [frame, ph, 0.035]],
      );
      const iw = pw - 2 * frame, ih = ph - 2 * frame;
      const nx = Math.max(1, Math.round(iw / step)), ny = Math.max(1, Math.round(ih / step));
      const xs = Array.from({ length: nx - 1 }, (_, i) => cx - iw / 2 + ((i + 1) * iw) / nx);
      const ys = Array.from({ length: ny - 1 }, (_, j) => wy - ih / 2 + ((j + 1) * ih) / ny);
      for (const x of xs) list.push([[x, wy, z], [bar, ih, 0.018]]);
      for (const y of ys) list.push([[cx, y, z], [iw, bar, 0.018]]);
      for (const x of xs) for (const y of ys) list.push([[x, y, z - 0.004], [0.026, 0.026, 0.026]]);
    }
    return list.length ? boxes(list) : null;
  }, [win, W, D]);
  useEffect(() => () => geo?.dispose(), [geo]);
  if (!geo) return null;
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={CEDAR} roughness={0.65} />
    </mesh>
  );
}

const LANTERN_BODY = new THREE.CylinderGeometry(0.13, 0.11, 0.34, 8, 1, true);
const LANTERN_CAP = new THREE.ConeGeometry(0.15, 0.16, 8);
/** eight brass ribs round the glass, one draw; made on first use (riad.tsx and rooms.tsx import each other) */
let ribs: THREE.BufferGeometry | null = null;
const lanternRibs = () => ribs ??= boxes(Array.from({ length: 8 }, (_, i): [V3, V3] => {
  const a = (i / 8) * Math.PI * 2;
  return [[Math.cos(a) * 0.125, 0, Math.sin(a) * 0.125], [0.018, 0.34, 0.018]];
}));

/**
 * A pierced brass lantern on a chain: eight brass ribs round an amber glass that glows once
 * the lamps are on (LightCtx), with a light of its own then. It casts no shadow: hung in
 * the sun's path, its shadow fell as a dark blot on the console.
 */
function Lantern({ at }: { at: V3 }) {
  const [x, y, z] = at;
  const { H } = useRoomSize();
  const { lamps } = useContext(LightCtx).day;
  const lit = lamps > 0.05;
  const chain = H - (y + 0.25);
  return (
    <group>
      {chain > 0.02 && <Cyl at={[x, y + 0.25 + chain / 2, z]} r={0.006} h={chain} color={BRASS} metal={1} rough={0.4} />}
      <mesh geometry={LANTERN_CAP} position={[x, y + 0.25, z]}>
        <meshStandardMaterial color={BRASS} metalness={1} roughness={0.35} />
      </mesh>
      <mesh geometry={lanternRibs()} position={[x, y, z]}>
        <meshStandardMaterial color={BRASS} metalness={1} roughness={0.35} />
      </mesh>
      <mesh geometry={LANTERN_BODY} position={[x, y, z]}>
        {lit
          ? <meshBasicMaterial color={hot("#ffb866", 0.8 + 2.2 * lamps)} toneMapped={false} side={THREE.DoubleSide} />
          : <meshStandardMaterial color="#c9874a" roughness={0.3} transparent opacity={0.75} emissive="#ffcf8a" emissiveIntensity={0.05} side={THREE.DoubleSide} />}
      </mesh>
      <Cyl at={[x, y - 0.19, z]} r={0.1} h={0.04} color={BRASS} metal={1} rough={0.35} />
      {lit && <pointLight position={[x, y, z]} color="#ffc27a" intensity={2.6 * lamps} distance={0} decay={2} />}
    </group>
  );
}

/** The living room as a riad: plain shapes at once, then the set (layouts/living-riad.json) fades in over them. */
export function RiadLiving(props: SetProps) {
  return (
    <WithSet
      {...props}
      code={
        <>
          <Table at={[0, 0, 0.22]} size={[1.3, 0.84, 0.4]} color={CEDAR} />
          {/* the seddari: base, velvet mattress, saffron cushions against the window wall */}
          <Box at={[0.55, 0.06, 4.98]} size={[2.6, 0.12, 0.8]} color={CEDAR} />
          <Soft at={[0.55, 0.22, 4.98]} size={[2.58, 0.2, 0.78]} color="#7a2c1f" r={0.05} />
          <Soft at={[0.55, 0.53, 5.25]} size={[2.5, 0.42, 0.18]} color="#c88d36" r={0.07} />
          <Box at={[0.5, 0.003, 3.55]} size={[2.6, 0.006, 1.8]} color="#8c2f1f" rough={1} />
          <Cyl at={[0.6, 0.46, 3.3]} r={0.36} h={0.02} color={BRASS} metal={1} rough={0.35} />
          <Cyl at={[0.6, 0.225, 3.3]} r={0.03} h={0.45} color={CEDAR} />
          <Soft at={[-0.45, 0.17, 2.95]} size={[0.5, 0.34, 0.5]} color="#7b4a2a" r={0.12} />
          <Soft at={[1.65, 0.16, 3.0]} size={[0.46, 0.32, 0.46]} color="#7b4a2a" r={0.12} />
          <Plant at={[-2.3, 0, 3.9]} />
        </>
      }
    />
  );
}

