"use client";

import { RoundedBox } from "@react-three/drei";
import { type ReactNode, createContext, useContext, useEffect, useMemo } from "react";
import * as THREE from "three";
import { ROOM_SIZE, type RoomId, type RoomSize } from "@/lib/rooms";
import { type PlantKind, buildPlant, potProfile, soilHeight } from "@/lib/plant";
import { type SurfaceId, repeated, surface } from "./surfaces";

// Every room is a box, in metres, as wide and as tall as the visitor's wall.
// The mirror hangs on the wall at z = 0 and reflects what is behind the
// camera, so each room is furnished at the back too: that is what shows up in
// the glass. The furniture is laid out for the usual 6 x 3 m wall; `Fit`
// moves it for any other wall, or leaves out what cannot fit.
const BASE_W = ROOM_SIZE.width / 100, BASE_H = ROOM_SIZE.height / 100, D = ROOM_SIZE.depth / 100;

const Size = createContext({ W: BASE_W, H: BASE_H });
const useSize = () => useContext(Size);
/** m kept between a piece and a wall or the ceiling */
const GAP = 0.05;

/**
 * A piece laid out for the usual room, moved for this one. `x` is its centre
 * and `half` half its width, `top` its highest point, in metres.
 * - against a side wall (`side`), it moves with that wall, and is left out
 *   on a wall under 3 m: there the camera stands where it would be;
 * - hung from the ceiling (`ceiling`), it moves with the ceiling;
 * - otherwise it slides in from a side wall that came closer, by at most
 *   `give` (beyond that it would crowd the mirror), and is left out if it
 *   still does not fit, or is too tall for the ceiling.
 */
function Fit({ x = 0, half, top = 0, side, ceiling = false, give = 0.6, children }: {
  x?: number; half: number; top?: number; side?: -1 | 1; ceiling?: boolean; give?: number; children: ReactNode;
}) {
  const { W, H } = useSize();
  let dx = 0;
  if (side) {
    if (W < 3) return null;
    dx = (side * (W - BASE_W)) / 2;
  }
  else {
    const reach = W / 2 - half - GAP;
    if (reach < 0) return null;
    dx = Math.max(-reach, Math.min(reach, x)) - x;
    if (Math.abs(dx) > give + 1e-6) return null;
  }
  const dy = ceiling ? H - BASE_H : 0;
  if (!ceiling && top > H - GAP) return null;
  if (side && Math.abs(x + dx) + half > W / 2 + 1e-6) return null;
  return dx || dy ? <group position={[dx, dy, 0]}>{children}</group> : <>{children}</>;
}

export const C = {
  white: "#f6f3ee", blush: "#f1c4b8", sage: "#b9cdaa", sky: "#bcd6e6", butter: "#f3dc94",
  walnut: "#6f4a33", oak: "#c9a77c", ink: "#2b2420", brass: "#b8935a", stone: "#d9d5ce", glow: "#ffe7b3",
};

type V3 = [number, number, number];

/** Furniture in oak or walnut gets the wood grain, not a flat colour. */
const GRAIN: Record<string, SurfaceId> = { [C.oak]: "oak", [C.walnut]: "walnut" };

export function Box({ at, size, color, rough = 0.85, rot }: { at: V3; size: V3; color: string; rough?: number; rot?: V3 }) {
  const grain = GRAIN[color];
  return (
    <mesh position={at} rotation={rot} castShadow receiveShadow>
      <boxGeometry args={size} />
      {grain ? <meshStandardMaterial {...surface(grain)} roughness={rough + 0.15} /> : <meshStandardMaterial color={color} roughness={rough} />}
    </mesh>
  );
}

/** Upholstery and bedding: a box with soft, rounded edges. */
export function Soft({ at, size, color, r = 0.05, rot }: { at: V3; size: V3; color: string; r?: number; rot?: V3 }) {
  return (
    <RoundedBox args={size} radius={Math.min(r, ...size.map((n) => n / 2 - 0.001))} smoothness={4} position={at} rotation={rot} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={1} />
    </RoundedBox>
  );
}

/** Upright cylinder: radius, height. */
export function Cyl({ at, r, h, color, rough = 0.8, metal = 0, rot }: { at: V3; r: number; h: number; color: string; rough?: number; metal?: number; rot?: V3 }) {
  return (
    <mesh position={at} rotation={rot} castShadow receiveShadow>
      <cylinderGeometry args={[r, r, h, 24]} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
    </mesh>
  );
}

/** A colour brighter than white, so the glow pass picks it up as a light. */
export const hot = (color: string, k: number) => new THREE.Color(color).multiplyScalar(k);

export function Ball({ at, r, color, glow = false }: { at: V3; r: number; color: string; glow?: boolean }) {
  return (
    <mesh position={at} castShadow={!glow}>
      <sphereGeometry args={[r, 24, 16]} />
      {glow ? <meshBasicMaterial color={hot(color, 3)} toneMapped={false} /> : <meshStandardMaterial color={color} roughness={0.9} />}
    </mesh>
  );
}

const POT_R = 0.19, POT_H = 0.42;
const POT = new THREE.LatheGeometry(potProfile(POT_R, POT_H), 40);

/**
 * A potted plant (lib/plant.ts): real leaf blades on arching stems, or a
 * snake plant's upright swords, in a lathe-turned pot with soil. The same
 * plant each time for a given spot.
 */
function Plant({ at, s = 1, kind = "floor", pot = C.butter }: { at: V3; s?: number; kind?: PlantKind; pot?: string }) {
  const [x, y, z] = at;
  const seed = Math.round((x * 31 + z * 17) * 100) >>> 0;
  const plant = useMemo(() => buildPlant(kind, seed, soilHeight(POT_H)), [kind, seed]);
  useEffect(() => () => { plant.leaves.dispose(); plant.stems?.dispose(); }, [plant]);
  return (
    <group position={[x, y, z]} scale={s}>
      <mesh geometry={POT} castShadow receiveShadow>
        <meshStandardMaterial color={pot} roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, soilHeight(POT_H) - 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[POT_R * 0.9, 32]} />
        <meshStandardMaterial color="#3d2c20" roughness={1} />
      </mesh>
      <mesh geometry={plant.leaves} castShadow receiveShadow>
        {/* waxy leaves: a soft sheen, lit from both sides */}
        <meshStandardMaterial vertexColors roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {plant.stems && (
        <mesh geometry={plant.stems} castShadow>
          <meshStandardMaterial color="#5d7340" roughness={0.7} />
        </mesh>
      )}
    </group>
  );
}

function Lamp({ at }: { at: V3 }) {
  const [x, y, z] = at;
  return (
    <group>
      <Cyl at={[x, y + 0.75, z]} r={0.015} h={1.5} color={C.walnut} />
      <Ball at={[x, y + 1.6, z]} r={0.19} color={C.glow} glow />
      <pointLight position={[x, y + 1.6, z]} color="#ffe2b0" intensity={2} distance={5} />
    </group>
  );
}

/** A table: top at the given height, four legs. */
function Table({ at, size, top = 0.035, color = C.walnut }: { at: V3; size: V3; top?: number; color?: string }) {
  const [x, y, z] = at, [w, h, d] = size;
  const lx = w / 2 - 0.04, lz = d / 2 - 0.04;
  return (
    <group>
      <Box at={[x, y + h - top / 2, z]} size={[w, top, d]} color={color} rough={0.6} />
      {[[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].map(([dx, dz], i) => (
        <Box key={i} at={[x + dx, y + (h - top) / 2, z + dz]} size={[0.035, h - top, 0.035]} color={color} rough={0.6} />
      ))}
    </group>
  );
}

// ── surfaces ────────────────────────────────────────────────

type FloorKind = "wood" | "tile" | "checker" | "concrete";

/** A surface repeated across a plane of w × h metres, `tile` metres per repeat. */
function useSurface(id: SurfaceId, w: number, h: number, tile: number) {
  const maps = useMemo(() => repeated(id, w / tile, h / tile), [id, w, h, tile]);
  useEffect(() => () => Object.values(maps).forEach((t) => t.dispose()), [maps]);
  return maps;
}

/** metres covered by one repeat of each floor */
const FLOOR_TILE: Record<FloorKind, number> = { wood: 1.1, tile: 1.2, checker: 1.6, concrete: 2.4 };

// ── the shell: walls, floor, ceiling, window ────────────────

type WindowKind = "single" | "wide" | "small";
type ShellProps = { wall: string; floor: FloorKind; window: WindowKind; evening: boolean; children?: ReactNode };

type Win = { at: [number, number]; size: [number, number]; bars: number };
const WINDOWS: Record<WindowKind, Win> = {
  single: { at: [-1.1, 1.65], size: [1.5, 1.7], bars: 2 },
  wide: { at: [0, 1.5], size: [4.4, 2.2], bars: 4 },
  small: { at: [1.6, 2.05], size: [0.9, 0.7], bars: 1 },
};

/** The window on the far wall, kept 20 cm in from the side walls and 15 cm under the ceiling. */
export function windowFor(kind: WindowKind, W: number, H: number): Win {
  const { at: [x, y], size: [w, h], bars } = WINDOWS[kind];
  const width = Math.min(w, W - 0.4);
  const bottom = Math.min(y - h / 2, H - 0.15 - 0.5);
  const top = Math.min(y + h / 2, H - 0.15);
  const reach = W / 2 - 0.2 - width / 2;
  return { at: [Math.max(-reach, Math.min(reach, x)), (bottom + top) / 2], size: [width, top - bottom], bars: width < 0.8 ? 1 : bars };
}

/** A painted plaster wall: the paint is the material colour, the plaster its texture. */
function Plaster({ w, h, color, at, ry = 0, shadow = true }: { w: number; h: number; color: string; at: V3; ry?: number; shadow?: boolean }) {
  const maps = useSurface("plaster", w, h, 1.6);
  return (
    <mesh position={at} rotation={[0, ry, 0]} receiveShadow={shadow}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color={color} {...maps} roughness={1} normalScale={new THREE.Vector2(0.18, 0.18)} />
    </mesh>
  );
}

function Shell({ wall, floor, window: kind, evening, children }: ShellProps) {
  const { W, H } = useSize();
  const floorMaps = useSurface(floor, W, D, FLOOR_TILE[floor]);
  const win = windowFor(kind, W, H);
  const side = (x: number, ry: number) => <Plaster w={D} h={H} color={wall} at={[x, H / 2, D / 2]} ry={ry} />;
  return (
    <group>
      <Plaster w={W} h={H} color={wall} at={[0, H / 2, 0]} />
      <mesh position={[0, 0, D / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial {...floorMaps} roughness={1} normalScale={new THREE.Vector2(0.5, 0.5)} />
      </mesh>
      <mesh position={[0, H, D / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshBasicMaterial color={evening ? "#bdb6ab" : "#f3efe8"} />
      </mesh>
      {side(-W / 2, Math.PI / 2)}
      {side(W / 2, -Math.PI / 2)}
      <Plaster w={W} h={H} color={wall} at={[0, H / 2, D]} ry={Math.PI} shadow={false} />
      {/* skirting board on the mirror wall */}
      <Box at={[0, 0.04, 0.008]} size={[W, 0.08, 0.016]} color={C.white} />

      {/* the window on the far wall: what the mirror catches first */}
      <mesh position={[win.at[0], win.at[1], D - 0.01]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={win.size} />
        <meshBasicMaterial color={evening ? "#2c3a57" : "#fffaf0"} toneMapped={false} />
      </mesh>
      {Array.from({ length: win.bars - 1 }, (_, i) => (
        <Box key={i} at={[win.at[0] - win.size[0] / 2 + ((i + 1) * win.size[0]) / win.bars, win.at[1], D - 0.03]} size={[0.045, win.size[1], 0.04]} color={C.white} />
      ))}
      <Box at={[win.at[0], win.at[1], D - 0.03]} size={[win.size[0], 0.045, 0.04]} color={C.white} />
      {children}
    </group>
  );
}

// ── furniture ───────────────────────────────────────────────

function Sofa({ at, color = C.blush }: { at: V3; color?: string }) {
  const [x, , z] = at;
  return (
    <group>
      <Soft at={[x, 0.2, z]} size={[2.1, 0.24, 0.85]} color={color} r={0.04} />
      {/* two seat cushions and two back cushions */}
      {[-0.45, 0.45].map((dx) => <Soft key={dx} at={[x + dx, 0.39, z - 0.04]} size={[0.86, 0.15, 0.7]} color={color} r={0.06} />)}
      <Soft at={[x, 0.55, z + 0.36]} size={[2.1, 0.62, 0.18]} color={color} r={0.07} />
      {[-0.45, 0.45].map((dx) => <Soft key={dx} at={[x + dx, 0.66, z + 0.22]} size={[0.84, 0.42, 0.16]} color={color} r={0.08} rot={[-0.12, 0, 0]} />)}
      <Soft at={[x - 0.98, 0.4, z]} size={[0.2, 0.5, 0.85]} color={color} r={0.08} />
      <Soft at={[x + 0.98, 0.4, z]} size={[0.2, 0.5, 0.85]} color={color} r={0.08} />
      <Soft at={[x - 0.5, 0.6, z + 0.08]} size={[0.42, 0.4, 0.14]} color={C.butter} r={0.07} rot={[-0.2, 0.15, 0]} />
      {/* short wooden feet */}
      {[[-1, -0.36], [1, -0.36], [-1, 0.36], [1, 0.36]].map(([dx, dz], i) => <Cyl key={i} at={[x + dx, 0.04, z + dz]} r={0.022} h={0.08} color={C.walnut} />)}
    </group>
  );
}

function Rug({ at, r, color }: { at: V3; r: number; color: string }) {
  return (
    <mesh position={at} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[r, 48]} />
      <meshStandardMaterial color={color} roughness={1} />
    </mesh>
  );
}

function Living() {
  return (
    <>
      <Fit half={0.65} top={1}>
        <Table at={[0, 0, 0.19]} size={[1.3, 0.8, 0.34]} />
        <Cyl at={[-0.42, 0.9, 0.2]} r={0.07} h={0.2} color={C.butter} />
        <Box at={[0.38, 0.83, 0.2]} size={[0.3, 0.05, 0.22]} color={C.sky} />
      </Fit>
      <Fit x={0.9} half={1.1} top={0.9} give={9}><Sofa at={[0.9, 0, 4.5]} /></Fit>
      <Fit x={0.4} half={1.25} give={9}><Rug at={[0.4, 0.006, 3]} r={1.25} color={C.sage} /></Fit>
      <Fit x={2.35} half={0.2} top={1.8} give={9}><Lamp at={[2.35, 0, 4.4]} /></Fit>
      <Fit x={-2.3} half={0.3} top={1.2} give={9}><Plant at={[-2.3, 0, 3.9]} /></Fit>
    </>
  );
}

function Hall() {
  return (
    <>
      <Fit half={0.55} top={1.05}>
        <Table at={[0, 0, 0.17]} size={[1.1, 0.8, 0.3]} color={C.oak} />
        <Box at={[0, 0.66, 0.17]} size={[1.02, 0.12, 0.26]} color={C.oak} rough={0.6} />
        <Cyl at={[0.36, 0.91, 0.17]} r={0.06} h={0.22} color={C.blush} />
        <Box at={[-0.3, 0.815, 0.17]} size={[0.28, 0.03, 0.18]} color={C.brass} rough={0.4} />
      </Fit>
      {/* coat pegs, and a coat */}
      <Fit x={2.1} half={0.55} top={1.8}>
        <Box at={[2.1, 1.75, 0.02]} size={[1.1, 0.07, 0.03]} color={C.walnut} />
        {[1.7, 2.1, 2.5].map((x) => <Cyl key={x} at={[x, 1.75, 0.07]} r={0.02} h={0.1} color={C.brass} rot={[Math.PI / 2, 0, 0]} metal={0.8} rough={0.4} />)}
        <Soft at={[2.1, 1.28, 0.1]} size={[0.42, 0.9, 0.12]} color={C.sage} r={0.05} />
      </Fit>
      <Fit x={2.2} half={0.5} top={0.44}><Box at={[2.2, 0.22, 0.3]} size={[1.0, 0.44, 0.38]} color={C.oak} /></Fit>
      {/* the front door, on the far wall */}
      <Fit x={1.4} half={0.48} top={2.1} give={9}>
        <Box at={[1.4, 1.05, D - 0.04]} size={[0.95, 2.1, 0.06]} color={C.walnut} rough={0.6} />
        <Ball at={[1.05, 1.02, D - 0.1]} r={0.035} color={C.brass} />
      </Fit>
      <Fit x={0.3} half={0.55} give={9}><Box at={[0.3, 0.008, 2.9]} size={[1.1, 0.012, 3.2]} color={C.blush} /></Fit>
      <Fit x={2.5} half={0.14} top={0.6} give={9}><Cyl at={[2.5, 0.3, 4.9]} r={0.14} h={0.6} color={C.sky} /></Fit>
      <Fit x={-2.3} half={0.3} top={1.1} give={9}><Plant at={[-2.3, 0, 4.6]} s={0.9} /></Fit>
    </>
  );
}

/** Glazed tiles half-way up the mirror wall, 30 cm each, with a capping strip. */
function WallTiles() {
  const { W } = useSize();
  const maps = useSurface("zellige", W, 1.2, 2.4);
  return (
    <group>
      <mesh position={[0, 0.6, 0.008]} receiveShadow>
        <boxGeometry args={[W, 1.2, 0.016]} />
        <meshStandardMaterial {...maps} roughness={1} normalScale={new THREE.Vector2(0.8, 0.8)} />
      </mesh>
      <Box at={[0, 1.205, 0.012]} size={[W, 0.018, 0.024]} color={C.white} rough={0.3} />
    </group>
  );
}

/** A countertop basin: a thin-walled bowl turned on a lathe. */
const BASIN = new THREE.LatheGeometry(
  [[0, 0.004], [0.15, 0.012], [0.19, 0.05], [0.205, 0.12], [0.215, 0.122], [0.212, 0.1], [0.2, 0.04], [0.16, 0], [0, 0]].map(([r, y]) => new THREE.Vector2(r, y)),
  48,
);

function Basin({ at }: { at: V3 }) {
  return (
    <mesh geometry={BASIN} position={at} castShadow receiveShadow>
      <meshStandardMaterial color={C.white} roughness={0.12} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Bath() {
  return (
    <>
      {/* tiles half-way up the mirror wall */}
      <WallTiles />
      {/* vanity, basin and tap */}
      <Fit half={0.65} top={1.1}>
        <Box at={[0, 0.45, 0.27]} size={[1.25, 0.72, 0.5]} color={C.oak} rough={0.6} />
        <Box at={[0, 0.83, 0.27]} size={[1.3, 0.04, 0.54]} color={C.white} rough={0.3} />
        <Box at={[0, 0.45, 0.525]} size={[0.012, 0.6, 0.006]} color={C.walnut} />
        <Basin at={[0, 0.85, 0.3]} />
        <Cyl at={[0, 0.965, 0.06]} r={0.014} h={0.23} color={C.brass} metal={1} rough={0.3} />
        <Box at={[0, 1.07, 0.12]} size={[0.024, 0.02, 0.14]} color={C.brass} rough={0.3} />
        <Cyl at={[0.45, 0.92, 0.2]} r={0.035} h={0.14} color={C.sage} />
      </Fit>
      {/* towel on its rail */}
      <Fit x={1.35} half={0.25} top={1.22}>
        <Box at={[1.35, 1.2, 0.05]} size={[0.5, 0.02, 0.02]} color={C.brass} rough={0.4} />
        <Soft at={[1.35, 0.95, 0.065]} size={[0.4, 0.5, 0.035]} color={C.blush} r={0.015} />
      </Fit>
      {/* bathtub and shower screen, at the back */}
      <Fit x={-1.4} half={0.95} top={0.62} give={9}>
        <Box at={[-1.4, 0.3, 4.75]} size={[1.9, 0.6, 0.85]} color={C.white} rough={0.25} />
        <Box at={[-1.4, 0.61, 4.75]} size={[1.7, 0.02, 0.66]} color={C.sky} rough={0.1} />
      </Fit>
      <Fit x={1.9} half={0.02} top={2.1} give={9}>
        <mesh position={[1.9, 1.05, 4.5]}>
          <boxGeometry args={[0.02, 2.1, 1.5]} />
          <meshStandardMaterial color="#dfeaf0" transparent opacity={0.35} roughness={0.1} />
        </mesh>
      </Fit>
      <Fit x={0.2} half={0.45} give={9}><Box at={[0.2, 0.008, 3.4]} size={[0.9, 0.014, 0.6]} color={C.sage} /></Fit>
      <Fit x={2.5} half={0.2} top={0.9} give={9}><Plant at={[2.5, 0, 2.9]} s={0.7} /></Fit>
    </>
  );
}

/** Curtains either side of the window, from just above the floor to just under the ceiling. */
function Curtains({ color }: { color: string }) {
  const { W, H } = useSize();
  const win = windowFor("single", W, H);
  const top = Math.min(2.8, H - 0.12), bottom = 0.3, h = top - bottom;
  const room = W / 2 - 0.25;
  const xs = [win.at[0] - win.size[0] / 2 - 0.3, win.at[0] + win.size[0] / 2 + 0.3].filter((x) => Math.abs(x) <= room);
  return <>{xs.map((x) => <Box key={x} at={[x, bottom + h / 2, D - 0.07]} size={[0.5, h, 0.08]} color={color} />)}</>;
}

function Bedroom() {
  return (
    <>
      {/* chest of drawers */}
      <Fit half={0.65} top={1.2}>
        <Box at={[0, 0.42, 0.25]} size={[1.3, 0.8, 0.46]} color={C.oak} rough={0.6} />
        {[0.22, 0.44, 0.66].map((y) => <Box key={y} at={[0, y, 0.482]} size={[1.22, 0.008, 0.004]} color={C.walnut} />)}
        {[0.11, 0.33, 0.55, 0.74].map((y) => <Ball key={y} at={[0, y, 0.49]} r={0.016} color={C.brass} />)}
        <Cyl at={[-0.42, 0.92, 0.25]} r={0.05} h={0.2} color={C.walnut} />
        <Ball at={[-0.42, 1.08, 0.25]} r={0.11} color={C.glow} glow />
        <Box at={[0.36, 0.85, 0.25]} size={[0.26, 0.06, 0.2]} color={C.blush} />
      </Fit>
      {/* bed, at the back */}
      <Fit x={0.2} half={0.9} top={1.25} give={9}>
        <Box at={[0.2, 0.2, 4.2]} size={[1.7, 0.3, 2.1]} color={C.oak} />
        <Soft at={[0.2, 0.42, 4.15]} size={[1.64, 0.2, 2.0]} color={C.white} r={0.07} />
        <Soft at={[0.2, 0.5, 3.75]} size={[1.7, 0.1, 1.2]} color={C.blush} r={0.045} />
        <Soft at={[0.2, 0.75, D - 0.08]} size={[1.8, 1.0, 0.1]} color={C.sage} r={0.045} />
        <Soft at={[-0.2, 0.6, 4.85]} size={[0.6, 0.16, 0.36]} color={C.white} r={0.07} />
        <Soft at={[0.6, 0.6, 4.85]} size={[0.6, 0.16, 0.36]} color={C.white} r={0.07} />
      </Fit>
      <Fit x={-1.05} half={0.21} top={0.8} give={9}>
        <Box at={[-1.05, 0.25, 4.95]} size={[0.42, 0.5, 0.38]} color={C.oak} />
        <Ball at={[-1.05, 0.66, 4.95]} r={0.12} color={C.glow} glow />
      </Fit>
      <Curtains color={C.sky} />
      <Fit x={0.2} half={1.1} give={9}><Rug at={[0.2, 0.006, 2.9]} r={1.1} color={C.butter} /></Fit>
    </>
  );
}

function Office() {
  return (
    <>
      {/* sideboard */}
      <Fit half={0.85} top={0.9}>
        <Box at={[0, 0.38, 0.23]} size={[1.7, 0.66, 0.42]} color={C.walnut} rough={0.6} />
        <Box at={[-0.28, 0.38, 0.442]} size={[0.008, 0.6, 0.004]} color={C.ink} />
        <Box at={[0.28, 0.38, 0.442]} size={[0.008, 0.6, 0.004]} color={C.ink} />
        <Box at={[0.55, 0.75, 0.23]} size={[0.3, 0.07, 0.22]} color={C.sky} />
        <Box at={[0.55, 0.81, 0.23]} size={[0.26, 0.05, 0.2]} color={C.butter} />
        <Plant at={[-0.6, 0.71, 0.23]} s={0.36} kind="snake" pot={C.white} />
      </Fit>
      {/* desk, chair and screen at the back */}
      <Fit x={0.3} half={0.85} top={1.25} give={9}>
        <Table at={[0.3, 0, 4.2]} size={[1.7, 0.74, 0.8]} color={C.oak} />
        <Box at={[0.3, 1.02, 4.42]} size={[0.62, 0.38, 0.03]} color={C.ink} rough={0.4} />
        <Cyl at={[0.3, 0.8, 4.42]} r={0.02} h={0.12} color={C.ink} />
        <Cyl at={[0.3, 0.22, 3.5]} r={0.03} h={0.44} color={C.ink} metal={0.6} />
        <Soft at={[0.3, 0.47, 3.5]} size={[0.5, 0.07, 0.5]} color={C.sage} r={0.03} />
        <Soft at={[0.3, 0.8, 3.27]} size={[0.48, 0.52, 0.06]} color={C.sage} r={0.025} />
      </Fit>
      {/* bookshelf on the side wall */}
      <Fit x={BASE_W / 2 - 0.18} half={0.17} top={2} side={1}>
        <Box at={[BASE_W / 2 - 0.18, 1.0, 3.6]} size={[0.34, 2.0, 1.2]} color={C.walnut} rough={0.7} />
        {[0.5, 1.0, 1.5].map((y, i) => <Box key={y} at={[BASE_W / 2 - 0.36, y + 0.16, 3.6]} size={[0.02, 0.3, 1.0]} color={[C.blush, C.sky, C.butter][i]} />)}
      </Fit>
      <Fit x={-2.3} half={0.2} top={1.8} give={9}><Lamp at={[-2.3, 0, 4.6]} /></Fit>
      <Fit x={0.3} half={1.3} give={9}><Rug at={[0.3, 0.006, 3.6]} r={1.3} color={C.stone} /></Fit>
    </>
  );
}

/** One styling station per mirror: a chair in front of each. The counter runs the length of the wall. */
function Salon({ xs }: { xs: number[] }) {
  const { W } = useSize();
  const run = Math.min(W - 0.4, 7.4);
  const globes = Math.max(1, Math.round(run / 1.1));
  return (
    <>
      <Box at={[0, 0.8, 0.17]} size={[run, 0.045, 0.32]} color={C.walnut} rough={0.5} />
      <Box at={[0, 0.5, 0.05]} size={[run, 0.6, 0.06]} color={C.walnut} rough={0.6} />
      {xs.map((x, i) => (
        <group key={i}>
          <Cyl at={[x - 0.22, 0.9, 0.17]} r={0.035} h={0.16} color={[C.blush, C.sky, C.butter, C.sage][i % 4]} />
          <Cyl at={[x - 0.13, 0.88, 0.2]} r={0.028} h={0.12} color={C.white} />
          <Box at={[x + 0.2, 0.84, 0.17]} size={[0.2, 0.03, 0.12]} color={C.ink} />
          {/* the chair */}
          <Cyl at={[x, 0.02, 1.05]} r={0.28} h={0.04} color={C.ink} metal={0.7} rough={0.4} />
          <Cyl at={[x, 0.24, 1.05]} r={0.04} h={0.42} color={C.brass} metal={1} rough={0.35} />
          <Soft at={[x, 0.5, 1.05]} size={[0.52, 0.12, 0.5]} color={C.ink} r={0.05} />
          <Soft at={[x, 0.8, 1.29]} size={[0.5, 0.5, 0.08]} color={C.ink} r={0.035} />
          <Box at={[x - 0.28, 0.66, 1.05]} size={[0.05, 0.05, 0.42]} color={C.brass} rough={0.4} />
          <Box at={[x + 0.28, 0.66, 1.05]} size={[0.05, 0.05, 0.42]} color={C.brass} rough={0.4} />
        </group>
      ))}
      {/* globe lights above the stations, hung from the ceiling */}
      <Fit half={run / 2} ceiling>
        {Array.from({ length: globes }, (_, i) => (globes === 1 ? 0 : -run / 2 + 0.6 + (i * (run - 1.2)) / (globes - 1))).map((x) => (
          <Ball key={x} at={[x, 2.62, 0.22]} r={0.085} color={C.glow} glow />
        ))}
        <Box at={[0, 2.72, 0.2]} size={[run - 0.8, 0.03, 0.05]} color={C.brass} rough={0.4} />
      </Fit>
      {/* waiting bench and reception, at the back */}
      <Fit x={-1.5} half={0.95} top={0.9} give={9}>
        <Soft at={[-1.5, 0.24, 4.85]} size={[1.9, 0.3, 0.6]} color={C.blush} r={0.06} />
        <Soft at={[-1.5, 0.62, 5.12]} size={[1.9, 0.5, 0.14]} color={C.blush} r={0.06} />
      </Fit>
      <Fit x={1.9} half={0.65} top={1.1} give={9}>
        <Box at={[1.9, 0.52, 4.5]} size={[1.2, 1.04, 0.5]} color={C.walnut} rough={0.6} />
        <Box at={[1.9, 1.06, 4.5]} size={[1.3, 0.04, 0.58]} color={C.white} rough={0.3} />
      </Fit>
      <Fit x={2.7} half={0.25} top={1.1} give={9}><Plant at={[2.7, 0, 3.4]} s={0.8} /></Fit>
    </>
  );
}

function Shop() {
  const clothes = [C.blush, C.sky, C.butter, C.sage, C.white, C.ink];
  return (
    <>
      {/* clothes rail on the mirror wall */}
      <Fit x={2.05} half={0.75} top={1.62}>
        <Cyl at={[2.05, 1.6, 0.3]} r={0.014} h={1.5} color={C.brass} metal={1} rough={0.35} rot={[0, 0, Math.PI / 2]} />
        <Cyl at={[1.32, 0.8, 0.3]} r={0.014} h={1.6} color={C.brass} metal={1} rough={0.35} />
        <Cyl at={[2.78, 0.8, 0.3]} r={0.014} h={1.6} color={C.brass} metal={1} rough={0.35} />
        {clothes.map((color, i) => <Box key={i} at={[1.5 + i * 0.22, 1.16, 0.3]} size={[0.05, 0.8 - (i % 3) * 0.12, 0.42]} color={color} />)}
      </Fit>
      {/* a pouf to try shoes on */}
      <Fit x={-1.5} half={0.3} top={0.4}><Cyl at={[-1.5, 0.2, 0.9]} r={0.3} h={0.4} color={C.blush} /></Fit>
      <Fit half={1.3} give={9}><Rug at={[0, 0.006, 1.6]} r={1.3} color={C.stone} /></Fit>
      {/* fitting room, counter and shelves at the back */}
      <Fit x={-2.2} half={0.65} top={2.26} give={9}>
        <Box at={[-2.2, 1.1, 4.9]} size={[1.1, 2.2, 0.06]} color={C.sage} />
        <Box at={[-2.2, 2.24, 4.9]} size={[1.3, 0.04, 0.08]} color={C.brass} rough={0.4} />
      </Fit>
      <Fit x={1.7} half={0.8} top={1.04} give={9}>
        <Box at={[1.7, 0.5, 4.3]} size={[1.5, 1.0, 0.55]} color={C.oak} rough={0.6} />
        <Box at={[1.7, 1.02, 4.3]} size={[1.6, 0.04, 0.62]} color={C.white} rough={0.3} />
      </Fit>
      <Fit x={-BASE_W / 2 + 0.17} half={0.16} top={2.1} side={-1}>
        {[0.9, 1.4, 1.9].map((y) => <Box key={y} at={[-BASE_W / 2 + 0.17, y, 2.6]} size={[0.32, 0.035, 1.6]} color={C.oak} />)}
        {[0.9, 1.4, 1.9].map((y, i) => <Box key={y} at={[-BASE_W / 2 + 0.17, y + 0.09, 2.3 + i * 0.3]} size={[0.26, 0.14, 0.36]} color={clothes[i]} />)}
      </Fit>
      {/* between the camera and the mirror: it never slides in front of the glass */}
      <Fit x={2.6} half={0.25} top={1.1}><Plant at={[2.6, 0, 1.8]} s={0.8} /></Fit>
    </>
  );
}

// ── one entry per room ──────────────────────────────────────

type Mood = { ambient: number; sun: number; tint: string };
const LOOK: Record<RoomId, { floor: FloorKind; window: WindowKind; mood: Mood }> = {
  living: { floor: "wood", window: "single", mood: { ambient: 0.6, sun: 1.8, tint: "#fff4e2" } },
  hall: { floor: "wood", window: "small", mood: { ambient: 0.65, sun: 1.5, tint: "#fff1dc" } },
  bath: { floor: "tile", window: "small", mood: { ambient: 0.7, sun: 1.6, tint: "#f1f6fb" } },
  bedroom: { floor: "wood", window: "single", mood: { ambient: 0.55, sun: 1.5, tint: "#ffeeda" } },
  office: { floor: "wood", window: "single", mood: { ambient: 0.65, sun: 1.8, tint: "#fbf7ef" } },
  salon: { floor: "checker", window: "wide", mood: { ambient: 0.75, sun: 1.9, tint: "#ffffff" } },
  shop: { floor: "concrete", window: "wide", mood: { ambient: 0.75, sun: 1.9, tint: "#fffaf2" } },
};

export const moodOf = (room: RoomId) => LOOK[room].mood;

/** The room around the mirror. xs: centre of each mirror, in metres; size: the visitor's wall, in cm. */
export function Room({ room, wall, evening, xs, size }: { room: RoomId; wall: string; evening: boolean; xs: number[]; size: RoomSize }) {
  const look = LOOK[room];
  const dims = useMemo(() => ({ W: size.width / 100, H: size.height / 100 }), [size.width, size.height]);
  return (
    <Size.Provider value={dims}>
    <Shell wall={wall} floor={look.floor} window={look.window} evening={evening}>
      {room === "living" && <Living />}
      {room === "hall" && <Hall />}
      {room === "bath" && <Bath />}
      {room === "bedroom" && <Bedroom />}
      {room === "office" && <Office />}
      {room === "salon" && <Salon xs={xs} />}
      {room === "shop" && <Shop />}
    </Shell>
    </Size.Provider>
  );
}
