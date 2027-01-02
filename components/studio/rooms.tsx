"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { type DecorId, type FloorId, ROOMS, ROOM_SIZE, type RoomId, type StyleId } from "@/lib/rooms";
import { type Daylight, sunPatch } from "@/lib/daylight";
import { DOOR, SILL_OVER, WINDOW_FRAME, type WindowKind, doorAt, windowAt } from "@/lib/farWall";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type PlantKind, buildPlant, potProfile, soilHeight } from "@/lib/plant";
import { roomProbeUrl, setStyle } from "@/lib/roomSet";
import { DAY_LIGHT, LightCtx, type RoomLight } from "./roomLight";
export { LightCtx, type RoomLight };
import { LAMP_RAIL, TRIM } from "./lightPhoto";
import { isTemplate, stationCopies } from "@/lib/stations";
import { aside } from "@/lib/wallAside";
import { type RoomSet, type ShellScan, refines, useRoomSet, useShellScan } from "./materials";
import { type SurfaceId, repeated, surface } from "./surfaces";
import { JapandiLiving, JapandiShell } from "./japandi";
import { MinimalLiving, MinimalShell } from "./minimal";
import { RiadLiving, RiadShell } from "./riad";
import { Straight } from "./addedLight";
import { warmPieces } from "./warm";
import { ClothesRail, FoldedShelf, RAIL_HALF, SHELF_HALF } from "./shopWall";

// Every room is a box, in metres: 6 x 3 m unless the buyer typed their own wall. The mirror
// hangs on the wall at z = 0 and reflects what is behind the camera, so each room is
// furnished at the back too: that is what shows up in the glass.
export type RoomMetres = { W: number; H: number; D: number };
export const RoomSize = createContext<RoomMetres>({ W: ROOM_SIZE.width / 100, H: ROOM_SIZE.height / 100, D: ROOM_SIZE.depth / 100 });
export const useRoomSize = () => useContext(RoomSize);

export const C = {
  white: "#f6f3ee", blush: "#f1c4b8", sage: "#b9cdaa", sky: "#bcd6e6", butter: "#f3dc94",
  walnut: "#6f4a33", oak: "#c9a77c", ink: "#2b2420", brass: "#b8935a", stone: "#d9d5ce", glow: "#ffe7b3",
};

export type V3 = [number, number, number];

/** Furniture in oak or walnut gets the wood grain, not a flat colour. */
const GRAIN: Record<string, SurfaceId> = { [C.oak]: "oak", [C.walnut]: "walnut" };

export function Box({ at, size, color, rough = 0.85, rot, name }: { at: V3; size: V3; color: string; rough?: number; rot?: V3; name?: string }) {
  const grain = GRAIN[color];
  return (
    <mesh name={name} position={at} rotation={rot} castShadow receiveShadow>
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

/** grown once a visit: a handful of spots, and the rooms come back to them. The graphics card's copy is freed with the page */
const grown = new Map<string, ReturnType<typeof buildPlant>>();
function plantOf(kind: PlantKind, seed: number) {
  const key = `${kind}${seed}`;
  let p = grown.get(key);
  if (!p) grown.set(key, p = buildPlant(kind, seed, soilHeight(POT_H)));
  return p;
}

/**
 * A potted plant (lib/plant.ts): real leaf blades on arching stems, or a
 * snake plant's upright swords, in a lathe-turned pot with soil. The same
 * plant each time for a given spot.
 */
export function Plant({ at, s = 1, kind = "floor", pot = C.butter }: { at: V3; s?: number; kind?: PlantKind; pot?: string }) {
  const [x, y, z] = at;
  const seed = Math.round((x * 31 + z * 17) * 100) >>> 0;
  const plant = plantOf(kind, seed);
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

/** how furnished the room is (lib/rooms.ts decorIds): bare draws no furniture, styled leaves out the set's "lived-" pieces */
const DecorCtx = createContext<DecorId>("styled");

/** A floor lamp: a frosted shade by day; lit as the light goes, its light falling off as a bulb's does. */
function Lamp({ at }: { at: V3 }) {
  const [x, y, z] = at;
  const { lamps } = useContext(LightCtx).day;
  return (
    <group>
      <Cyl at={[x, y + 0.75, z]} r={0.015} h={1.5} color={C.walnut} />
      <mesh position={[x, y + 1.6, z]} castShadow={lamps < 0.05}>
        <sphereGeometry args={[0.19, 24, 16]} />
        {lamps > 0.05
          ? <meshBasicMaterial color={hot(C.glow, 0.9 + 2.1 * lamps)} toneMapped={false} />
          : <meshStandardMaterial color="#f4efe6" roughness={0.6} emissive="#fff4e0" emissiveIntensity={0.08} />}
      </mesh>
      {lamps > 0.05 && <pointLight position={[x, y + 1.6, z]} color="#ffd9a0" intensity={4.5 * lamps} distance={0} decay={2} />}
    </group>
  );
}

/** A table: top at the given height, four legs. */
export function Table({ at, size, top = 0.035, color = C.walnut }: { at: V3; size: V3; top?: number; color?: string }) {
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


/** A surface repeated across a plane of w × h metres, `tile` metres per repeat. */
export function useSurface(id: SurfaceId, w: number, h: number, tile: number) {
  const maps = useMemo(() => repeated(id, w / tile, h / tile), [id, w, h, tile]);
  useEffect(() => () => Object.values(maps).forEach((t) => t.dispose()), [maps]);
  return maps;
}

/**
 * Each floor: its scan (none for zellige, drawn in code), the metres one repeat of the scan
 * covers on the floor, and the drawn surface that stands in until the scan arrives.
 */
const FLOORS: Record<FloorId, { scan: ShellScan | null; tile: number; drawn: SurfaceId; drawnTile: number }> = {
  herringbone: { scan: "floor-herringbone", tile: 3.4, drawn: "wood", drawnTile: 1.1 },
  oak: { scan: "floor-oak", tile: 1.7, drawn: "wood", drawnTile: 1.1 },
  terrazzo: { scan: "floor-terrazzo", tile: 1, drawn: "concrete", drawnTile: 2.4 },
  travertine: { scan: "floor-travertine", tile: 2, drawn: "tile", drawnTile: 1.2 },
  zellige: { scan: null, tile: 1.2, drawn: "zellige", drawnTile: 1.2 },
  concrete: { scan: "floor-concrete", tile: 2.4, drawn: "concrete", drawnTile: 2.4 },
};
/** metres one repeat of the plaster scan covers */
const PLASTER_TILE = 3.2;

// ── the shell: walls, floor, ceiling, window ────────────────

type ShellProps = { wall: string; floor: FloorId; window: WindowKind; children?: ReactNode };

/** A painted plaster wall: the paint is the material colour, the plaster its texture. */
export function Plaster({ w, h, color, at, ry = 0, shadow = true }: { w: number; h: number; color: string; at: V3; ry?: number; shadow?: boolean }) {
  const drawn = useSurface("plaster", w, h, 1.6);
  // the lime plaster scan, once here, gives the wall its trowel marks; the drawn grain stays as colour
  const scan = useShellScan("plaster", w / PLASTER_TILE, h / PLASTER_TILE);
  const maps = scan ? { map: drawn.map, roughnessMap: scan.roughnessMap, normalMap: scan.normalMap } : drawn;
  return (
    <mesh position={at} rotation={[0, ry, 0]} receiveShadow={shadow}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color={color} {...maps} roughness={1} normalScale={new THREE.Vector2(scan ? 0.35 : 0.18, scan ? 0.35 : 0.18)} />
    </mesh>
  );
}

/** boxes as [centre, size], merged into one mesh: the white woodwork costs one draw */
export function boxes(list: [V3, V3][]) {
  const parts = list.map(([at, size]) => new THREE.BoxGeometry(...size).translate(...at));
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

/** the wood's grain is drawn along u: turned a quarter, it runs up the piece, as on a door */
function upright(g: THREE.BufferGeometry) {
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return g;
}

/** Sky in the window: brighter and warmer at the horizon, deeper above. */
function Sky({ w, h, day }: { w: number; h: number; day: Daylight }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h, 1, 1);
    const top = new THREE.Color(day.sky);
    const low = top.clone().lerp(new THREE.Color(day.elevation > 0 ? "#fff3e2" : "#4a3f58"), day.elevation > 0 ? 0.55 : 0.4);
    // plane vertices: top-left, top-right, bottom-left, bottom-right
    const c = [top, top, low, low].flatMap((k) => [k.r, k.g, k.b]);
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    return g;
  }, [w, h, day.sky, day.elevation]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors color={new THREE.Color(1, 1, 1).multiplyScalar(day.skyGlow)} toneMapped={false} />
    </mesh>
  );
}

/** The sun through the window, lying on the floor (lib/daylight.ts sunPatch). */
function SunPatch({ win, W, D }: { win: { at: [number, number]; size: [number, number] }; W: number; D: number }) {
  const { day, sunAt } = useContext(LightCtx);
  const geo = useMemo(() => {
    const n = Math.hypot(...sunAt);
    // the window seen from inside the room: its left edge is at +x from behind, mirrored here
    const pts = sunPatch(
      { x0: win.at[0] - win.size[0] / 2, x1: win.at[0] + win.size[0] / 2, y0: win.at[1] - win.size[1] / 2, y1: win.at[1] + win.size[1] / 2 },
      { W, D }, [sunAt[0] / n, sunAt[1] / n, sunAt[2] / n],
    );
    if (pts.length < 3) return null;
    return new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
  }, [win.at, win.size, W, D, sunAt]);
  useEffect(() => () => geo?.dispose(), [geo]);
  // A soft edge, not a cut-out: each floor point is traced back along the sun to the window
  // plane, and the light fades in over a penumbra that widens the further the light has
  // travelled from the window (the sky around the sun blurs it), wider still with a low sun.
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // a new material per hour or window, not uniforms written in place: three.js keeps one
    // compiled program for the same shader, so this costs no recompile
    uniforms: {
      color: { value: new THREE.Color(day.sunColor) }, strength: { value: 0.26 * day.sun },
      sun: { value: new THREE.Vector3(...sunAt).normalize() },
      win: { value: new THREE.Vector4(win.at[0] - win.size[0] / 2, win.at[0] + win.size[0] / 2, win.at[1] - win.size[1] / 2, win.at[1] + win.size[1] / 2) },
      D: { value: D }, soft: { value: day.shadowSoft / 100 },
    },
    // the shape's own plane: x across, y = -z on the floor (as sunPatch's points were laid in)
    vertexShader: `varying vec2 vF; void main() { vF = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 color; uniform float strength; uniform vec3 sun; uniform vec4 win; uniform float D; uniform float soft;
      varying vec2 vF;
      void main() {
        float back = (D - vF.y) / sun.z;               // how far back along the sun to the window wall
        float y = back * sun.y, x = vF.x + back * sun.x;
        float e = min(min(x - win.x, win.y - x), min(y - win.z, win.w - y));
        float pen = soft * (0.35 + y);                 // penumbra in window metres, wider further away
        gl_FragColor = vec4(color * strength * smoothstep(-pen, pen, e), 1.0);
      }`,
  }), [day.sunColor, day.sun, day.shadowSoft, sunAt, win.at, win.size, D]);
  useEffect(() => () => mat.dispose(), [mat]);
  if (!geo || day.sun < 0.02) return null;
  return <mesh geometry={geo} material={mat} position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1} />;
}

/** dress: the style whose walls get its own dress (riad.tsx, japandi.tsx, minimal.tsx), null for the plain shell */
function Shell({ wall, floor, window: kind, dress = null, children }: ShellProps & { dress?: "riad" | "japandi" | "minimal" | null }) {
  const { W, H, D } = useRoomSize();
  const { day } = useContext(LightCtx);
  const fl = FLOORS[floor];
  const drawnFloor = useSurface(fl.drawn, W, D, fl.drawnTile);
  const scanFloor = useShellScan(fl.scan, W / fl.tile, D / fl.tile);
  const floorMaps = scanFloor ?? drawnFloor;
  const win = useMemo(() => windowAt(kind, W, H), [kind, W, H]);
  // skirting, a cornice where the walls meet the ceiling, and the window's frame, sill and bars
  const trim = useMemo(() => {
    const [wx, wy] = win.at, [ww, wh] = win.size, f = WINDOW_FRAME, zf = D - 0.035;
    const list: [V3, V3][] = [
      [[0, 0.04, 0.008], [W, 0.08, 0.016]],
      [[0, H - 0.035, 0.03], [W, 0.07, 0.06]],
      [[-W / 2 + 0.03, H - 0.035, D / 2], [0.06, 0.07, D]],
      [[W / 2 - 0.03, H - 0.035, D / 2], [0.06, 0.07, D]],
      [[wx, wy + wh / 2 + f / 2, zf], [ww + 2 * f, f, 0.07]],
      [[wx, wy - wh / 2 - f / 2, zf], [ww + 2 * f, f, 0.07]],
      [[wx - ww / 2 - f / 2, wy, zf], [f, wh, 0.07]],
      [[wx + ww / 2 + f / 2, wy, zf], [f, wh, 0.07]],
      // the sill, deep enough to hold a pot
      [[wx, wy - wh / 2 - f - 0.02, D - 0.09], [ww + 2 * (f + SILL_OVER), 0.04, 0.18]],
      [[wx, wy, D - 0.03], [ww, 0.045, 0.04]],
      ...Array.from({ length: win.bars - 1 }, (_, i): [V3, V3] => [[wx - ww / 2 + ((i + 1) * ww) / win.bars, wy, D - 0.03], [0.045, wh, 0.04]]),
    ];
    return boxes(list);
  }, [win, W, H, D]);
  useEffect(() => () => trim.dispose(), [trim]);
  const side = (x: number, ry: number) => <Plaster w={D} h={H} color={wall} at={[x, H / 2, D / 2]} ry={ry} />;
  // the ceiling is lit by what the room bounces up to it, and by the lamps
  const ceiling = 0.28 * day.ambient + 0.12 * day.lamps;
  return (
    <group>
      <Plaster w={W} h={H} color={wall} at={[0, H / 2, 0]} />
      <mesh position={[0, 0, D / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial key={scanFloor ? floor : fl.drawn} {...floorMaps} roughness={1} normalScale={new THREE.Vector2(0.5, 0.5)} />
      </mesh>
      <mesh position={[0, H, D / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#f3efe8" roughness={1} emissive="#f6efe4" emissiveIntensity={ceiling} />
      </mesh>
      {side(-W / 2, Math.PI / 2)}
      {side(W / 2, -Math.PI / 2)}
      <Plaster w={W} h={H} color={wall} at={[0, H / 2, D]} ry={Math.PI} shadow={false} />
      <mesh name={TRIM} geometry={trim} castShadow receiveShadow>
        <meshStandardMaterial color={C.white} roughness={0.6} />
      </mesh>

      {/* the window on the far wall, what the mirror catches first: the sky outside, then the glass */}
      <group position={[win.at[0], win.at[1], D - 0.01]} rotation={[0, Math.PI, 0]}>
        <Sky w={win.size[0]} h={win.size[1]} day={day} />
      </group>
      <mesh position={[win.at[0], win.at[1], D - 0.045]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={win.size} />
        <meshStandardMaterial color="#dfe9ee" transparent opacity={0.1} roughness={0.04} metalness={0.2} depthWrite={false} />
      </mesh>
      <SunPatch win={win} W={W} D={D} />
      {dress === "riad" && <RiadShell win={win} />}
      {dress === "japandi" && <JapandiShell win={win} />}
      {dress === "minimal" && <MinimalShell />}
      <Fit>{children}</Fit>
    </group>
  );
}

/**
 * Keeps the furniture inside the room when the wall is not the usual 6 x 3 m: a piece that
 * fits stays as drawn; a centred one too wide (a console, a counter) is narrowed to the wall;
 * anything else poking through a side wall or the ceiling is left out.
 */
/** asks Fit to measure again: a piece that lands later (the loaded set) */
const Refit = createContext<() => void>(() => {});

/** the parts of the back wall a composed piece takes, in metres: from x0 to x1, z into the room */
type Stands = { x0: number; x1: number; z: number }[];
const NONE: Stands = [];
const Taken = createContext<Stands>(NONE);

function Fit({ children }: { children?: ReactNode }) {
  const taken = useContext(Taken), takenKey = JSON.stringify(taken);
  const ref = useRef<THREE.Group>(null);
  const { W, H, D } = useRoomSize();
  const [round, setRound] = useState(0);
  const refit = useMemo(() => () => setRound((n) => n + 1), []);
  useLayoutEffect(() => {
    const g = ref.current;
    if (!g) return;
    const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
    const fit = () => {
      // the room's own place once; then each piece alone, not every piece again for every piece
      g.updateWorldMatrix(true, false);
      for (const o of g.children) {
        // undo the last fit, then measure the piece as drawn
        const was = o.userData.fit as { x: number; sx: number } | undefined;
        if (was) { o.position.x = was.x; o.scale.x = was.sx; } else o.userData.fit = { x: o.position.x, sx: o.scale.x };
        o.visible = true;
        o.updateWorldMatrix(false, true);
        // a baked piece's contact shadow spreads past the piece: measure the piece alone
        if (o.children.some((k) => k.name.endsWith("-shadow"))) {
          box.makeEmpty();
          for (const k of o.children) if (!k.name.endsWith("-shadow")) box.expandByObject(k);
        } else box.setFromObject(o);
        if (box.isEmpty()) continue;
        box.getCenter(c); box.getSize(sz);
        const half = W / 2 - 0.02;
        // a composed piece stands here: a console, a bed or a picture of the room would go through it (a rug may stay)
        if (box.max.y > 0.05 && box.min.y < 2.6 && taken.some((t) => box.min.z < t.z && box.max.x > t.x0 && box.min.x < t.x1)) { o.visible = false; continue; }
        if (box.max.y > H - 0.02) { o.visible = false; continue; }
        // in a room narrower than usual the camera stands among the back furniture: anything
        // tall there (a bookcase, a lamp, a screen), short of the far wall itself, is left out
        if (W < 5.99 && box.max.z > 3 && box.min.z < D - 0.3 && box.max.y > 1 && box.min.y < 2) { o.visible = false; continue; }
        // (the same rule as furnitureOf: a centred piece at most the wall less 30 cm)
        if (Math.abs(c.x) < 0.15 && sz.x > W - 0.3) {
          const a = (W - 0.3) / sz.x, x0 = o.userData.fit.x;
          o.scale.x = o.userData.fit.sx * a;
          o.position.x = a * (x0 - c.x);
          continue;
        }
        if (box.min.x < -half || box.max.x > half) o.visible = false;
      }
    };
    fit();
    // pieces built a frame later (plants, lathe shapes) are measured again
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- takenKey says when `taken` really changed
  }, [W, H, D, children, round, takenKey]);
  return <Refit.Provider value={refit}><group ref={ref}>{children}</group></Refit.Provider>;
}

const FADE_MS = 300;

type Fading = { m: THREE.Material; opacity: number; transparent: boolean; single: boolean }[];

/** every material of the pieces once, with the opacity it came with */
function materialsOf(pieces: THREE.Object3D[]): Fading {
  const list: Fading = [], seen = new Set<THREE.Material>();
  for (const o of pieces) o.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(c.material) ? c.material : [c.material]) if (!seen.has(m)) { seen.add(m); list.push({ m, opacity: m.opacity, transparent: m.transparent, single: m.forceSinglePass }); }
  });
  return list;
}

/** k = 0 hidden .. 1 as loaded; blended only while fading */
function fadeTo(list: Fading, k: number) {
  for (const e of list) {
    e.m.opacity = e.opacity * k;
    const transparent = e.transparent || k < 1;
    // a see-through piece with two sides is drawn twice, its back then its front, each with a program
    // of its own: not for the third of a second a solid piece fades in
    if (e.m.transparent !== transparent) { e.m.transparent = transparent; e.m.forceSinglePass = e.single || !e.transparent && transparent; e.m.needsUpdate = true; }
  }
}

/**
 * The loaded set's pieces, each a direct child of Fit (so a narrow wall slides or hides them
 * one by one), faded in over the code pieces they replace; at once with reduced motion, or when
 * they replace the same room's lite set (`instant`).
 * onShown: the fade is over and the code pieces can go.
 */
function SetPieces({ set, instant = false, onShown }: { set: RoomSet; instant?: boolean; onShown: () => void }) {
  const refit = useContext(Refit);
  const invalidate = useThree((s) => s.invalidate);
  const decor = useContext(DecorCtx);
  const pieces = set.pieces;
  // every piece fades in with the set; the everyday "lived-" ones only draw when the room is lived in
  // a station template (the salon chair) is not drawn where it was built: Salon() copies it under each mirror
  const drawn = useMemo(() => pieces.filter((o) => !isTemplate(o) && (decor === "lived" || !o.name.startsWith("lived-"))), [pieces, decor]);
  const mats = useMemo(() => materialsOf(pieces), [pieces]);
  const fade = useRef<{ t0: number | null; done: boolean }>({ t0: null, done: false });
  useLayoutEffect(() => {
    refit();
    const reduce = instant || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    fade.current = { t0: null, done: reduce };
    fadeTo(mats, reduce ? 1 : 0);
    if (reduce) onShown();
    invalidate();
    // left mid-fade (a room change): the shared materials go back as they came
    return () => fadeTo(mats, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mats]);
  // a change of décor: the narrow-wall fit measures again what is drawn
  useLayoutEffect(() => { refit(); invalidate(); }, [drawn, refit, invalidate]);
  useFrame(({ clock }) => {
    const f = fade.current;
    if (f.done) return;
    f.t0 ??= clock.elapsedTime;
    const k = Math.min(1, ((clock.elapsedTime - f.t0) * 1000) / FADE_MS);
    fadeTo(mats, k * k * (3 - 2 * k));
    if (k >= 1) { f.done = true; onShown(); } else invalidate();
  });
  return <>{drawn.map((o) => <primitive key={o.uuid} object={o} />)}</>;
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

/** the rugs' wool: quieter than the room's accents, as a rug covers a lot of floor */
const WOOL = { sage: "#a3a78d", clay: "#bf957f", ochre: "#c2a36c", stone: "#d3cabb" };
/** m: the side of one square of the woven pattern */
const WEAVE = 0.4;

/** A woven wool rug lying on the floor, its centre at `at`: round (`size` is its radius) or rectangular ([width, depth]). */
function Rug({ at, size, wool }: { at: [number, number]; size: number | [number, number]; wool: keyof typeof WOOL }) {
  const round = typeof size === "number";
  const w = round ? size * 2 : size[0], d = round ? size * 2 : size[1];
  const maps = useMemo(() => repeated("weave", w / WEAVE, d / WEAVE), [w, d]);
  useEffect(() => () => { for (const t of Object.values(maps)) t.dispose(); }, [maps]);
  return (
    <mesh position={[at[0], 0.007, at[1]]} receiveShadow>
      {round ? <cylinderGeometry args={[size, size, 0.014, 64]} /> : <boxGeometry args={[w, 0.014, d]} />}
      <meshStandardMaterial {...maps} color={WOOL[wool]} roughness={1} />
    </mesh>
  );
}

export type SetProps = { set: RoomSet | null; onSet?: (shown: boolean) => void };

/**
 * A room with a set: its code pieces (`code`) draw at once, the real set fades in over them,
 * and then they go. `children` are drawn either way (what the set does not have yet).
 */
export function WithSet({ set, onSet, code, children }: SetProps & { code: ReactNode; children?: ReactNode }) {
  const bare = useContext(DecorCtx) === "bare";
  // which set has finished fading in: a new set starts hidden again
  const [shownSet, setShownSet] = useState<RoomSet | null>(null);
  // the full set taking the lite one's place (CON-355): already shown, it comes in at once
  const refine = refines(set, shownSet);
  const shown = !bare && !!set && (shownSet === set || refine);
  useEffect(() => { onSet?.(shown); }, [shown, onSet]);
  useEffect(() => () => onSet?.(false), [onSet]);
  // an empty room: only the shell (the set still loads, for when the furniture comes back)
  if (bare) return null;
  return (
    <>
      {!shown && code}
      {set && <SetPieces set={set} instant={refine} onShown={() => setShownSet(set)} />}
      {children}
    </>
  );
}

/** The living room: drawn in code at once, then the real set (scripts/rooms/layouts/living.json) fades in over it. */
function Living(props: SetProps) {
  return (
    <WithSet
      {...props}
      code={
        <>
          <Table at={[0, 0, 0.19]} size={[1.3, 0.8, 0.34]} />
          <Cyl at={[-0.42, 0.9, 0.2]} r={0.07} h={0.2} color={C.butter} />
          <Box at={[0.38, 0.83, 0.2]} size={[0.3, 0.05, 0.22]} color={C.sky} />
          <Sofa at={[0.9, 0, 4.5]} />
          <Plant at={[-2.3, 0, 3.9]} />
        </>
      }
    >
      {/* not in the set yet: the rug, and the lamp that lights the evening */}
      <Rug at={[0.4, 3]} size={1.25} wool="sage" />
      <Lamp at={[2.35, 0, 4.4]} />
    </WithSet>
  );
}

/** The hall: the console, its vase and bowl, the bench and the plant come from the set (layouts/hall.json). */
/**
 * One stand-in palette per style, shared by every room: the shapes drawn while a style's baked
 * set loads (wood: cases and frames; head: headboard; sheet, throw: bedding; rug: rugs and mats).
 */
const STYLE_TONES = {
  riad: { wood: "#6b3f24", head: "#5a3420", sheet: "#efe9df", throw: "#7a2c1f", rug: "#8c2f1f" },
  japandi: { wood: "#b89770", head: "#b89770", sheet: "#e4dccd", throw: "#3a3836", rug: "#c2a77f" },
  minimal: { wood: "#d6cdbd", head: "#bdb4a6", sheet: "#f1ede6", throw: "#e6dfd3", rug: "#ddd5c8" },
} as const;
type Dress = keyof typeof STYLE_TONES | null;

/**
 * The front door, on the far wall: a plain walnut leaf, a white casing round it and a brass knob.
 * One piece, so Fit keeps or hides it whole.
 */
function FrontDoor({ x }: { x: number }) {
  const { D } = useRoomSize();
  const { w, h, casing: c } = DOOR;
  const { leaf, casing } = useMemo(() => ({
    leaf: upright(boxes([[[x, h / 2, D - 0.025], [w, h, 0.05]]])),
    casing: boxes([
      [[x - (w + c) / 2, (h + c) / 2, D - 0.035], [c, h + c, 0.07]],
      [[x + (w + c) / 2, (h + c) / 2, D - 0.035], [c, h + c, 0.07]],
      [[x, h + c / 2, D - 0.035], [w, c, 0.07]],
    ]),
  }), [x, w, h, c, D]);
  useEffect(() => () => { leaf.dispose(); casing.dispose(); }, [leaf, casing]);
  return (
    <group>
      <mesh geometry={leaf} castShadow receiveShadow>
        <meshStandardMaterial {...surface("walnut")} roughness={0.75} />
      </mesh>
      <mesh geometry={casing} castShadow receiveShadow>
        <meshStandardMaterial color={C.white} roughness={0.6} />
      </mesh>
      <Ball at={[x - w / 2 + 0.08, 1.02, D - 0.08]} r={0.035} color={C.brass} />
    </group>
  );
}

function Hall({ dress = null, ...props }: SetProps & { dress?: Dress }) {
  const { W, H } = useRoomSize();
  // the riad and Japandi windows have shutters or screens beside them
  const doorX = doorAt(windowAt(LOOK.hall.window, W, H), W, H, dress === "riad" || dress === "japandi");
  const t = dress ? STYLE_TONES[dress] : null;
  return (
    <WithSet
      {...props}
      code={t ? (
        <>
          <Box at={[0, 0.42, 0.19]} size={[1.1, 0.84, 0.36]} color={t.wood} rough={0.6} />
          <Box at={[2.2, 0.22, 0.22]} size={[1.0, 0.44, 0.36]} color={t.wood} rough={0.6} />
          <Box at={[0.3, 0.003, 2.9]} size={[1.1, 0.006, 3.0]} color={t.rug} rough={1} />
        </>
      ) : (
        <>
          <Table at={[0, 0, 0.17]} size={[1.1, 0.8, 0.3]} color={C.oak} />
          <Box at={[0, 0.66, 0.17]} size={[1.02, 0.12, 0.26]} color={C.oak} rough={0.6} />
          <Cyl at={[0.36, 0.91, 0.17]} r={0.06} h={0.22} color={C.blush} />
          <Box at={[-0.3, 0.815, 0.17]} size={[0.28, 0.03, 0.18]} color={C.brass} rough={0.4} />
          <Box at={[2.2, 0.22, 0.3]} size={[1.0, 0.44, 0.38]} color={C.oak} />
          <Plant at={[-2.3, 0, 4.6]} s={0.9} />
        </>
      )}
    >
      {/* coat pegs, and a coat */}
      <Box at={[2.1, 1.75, 0.02]} size={[1.1, 0.07, 0.03]} color={C.walnut} />
      {[1.7, 2.1, 2.5].map((x) => <Cyl key={x} at={[x, 1.75, 0.07]} r={0.02} h={0.1} color={C.brass} rot={[Math.PI / 2, 0, 0]} metal={0.8} rough={0.4} />)}
      <Soft at={[2.1, 1.28, 0.1]} size={[0.42, 0.9, 0.12]} color={C.sage} r={0.05} />
      {/* the front door, on the far wall */}
      {doorX !== null && <FrontDoor x={doorX} />}
      {/* the runner: baked with the set in a style */}
      {!dress && <Rug at={[0.3, 2.9]} size={[1.1, 3.2]} wool="clay" />}
      <Cyl at={[2.5, 0.3, 4.9]} r={0.14} h={0.6} color={C.sky} />
    </WithSet>
  );
}

/** Glazed tiles half-way up the mirror wall, 30 cm each, with a capping strip. */
function WallTiles() {
  const { W } = useRoomSize();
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

/** A countertop basin: a thin-walled bowl turned on a lathe, its outline walked so the faces look outwards (shadows need that). */
const BASIN = new THREE.LatheGeometry(
  [[0, 0.004], [0.15, 0.012], [0.19, 0.05], [0.205, 0.12], [0.215, 0.122], [0.212, 0.1], [0.2, 0.04], [0.16, 0], [0, 0]].reverse().map(([r, y]) => new THREE.Vector2(r, y)),
  48,
);

function Basin({ at }: { at: V3 }) {
  return (
    <mesh geometry={BASIN} position={at} castShadow receiveShadow>
      <meshStandardMaterial color={C.white} roughness={0.12} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Bath({ dress = null, ...props }: SetProps & { dress?: Dress }) {
  const t = dress ? STYLE_TONES[dress] : null;
  return (
    <WithSet
      {...props}
      code={t ? (
        <>
          <Box at={[0, 0.405, 0.26]} size={[1.25, 0.81, 0.48]} color={t.wood} rough={0.6} />
          <Box at={[0.2, 0.003, 3.4]} size={[0.9, 0.006, 0.6]} color={t.rug} rough={1} />
        </>
      ) : (
        <>
          <Box at={[0, 0.45, 0.27]} size={[1.25, 0.72, 0.5]} color={C.oak} rough={0.6} />
          <Box at={[0, 0.45, 0.525]} size={[0.012, 0.6, 0.006]} color={C.walnut} />
          <Cyl at={[0.45, 0.92, 0.2]} r={0.035} h={0.14} color={C.sage} />
          <Plant at={[2.5, 0, 2.9]} s={0.7} />
        </>
      )}
    >
      {/* tiles half-way up the mirror wall */}
      <WallTiles />
      {/* counter slab, basin and tap, on the vanity */}
      <Box at={[0, 0.83, 0.27]} size={[1.3, 0.04, 0.54]} color={C.white} rough={0.3} />
      <Basin at={[0, 0.85, 0.3]} />
      <Cyl at={[0, 0.965, 0.06]} r={0.014} h={0.23} color={C.brass} metal={1} rough={0.3} />
      <Box at={[0, 1.07, 0.12]} size={[0.024, 0.02, 0.14]} color={C.brass} rough={0.3} />
      {/* towel on its rail */}
      <Box at={[1.35, 1.2, 0.05]} size={[0.5, 0.02, 0.02]} color={C.brass} rough={0.4} />
      <Soft at={[1.35, 0.95, 0.065]} size={[0.4, 0.5, 0.035]} color={C.blush} r={0.015} />
      {/* bathtub and shower screen, at the back */}
      <Box at={[-1.4, 0.3, 4.75]} size={[1.9, 0.6, 0.85]} color={C.white} rough={0.25} />
      <Box at={[-1.4, 0.61, 4.75]} size={[1.7, 0.02, 0.66]} color={C.sky} rough={0.1} />
      <mesh position={[1.9, 1.05, 4.5]}>
        <boxGeometry args={[0.02, 2.1, 1.5]} />
        <meshStandardMaterial color="#dfeaf0" transparent opacity={0.35} roughness={0.1} />
      </mesh>
      {/* the mat: baked with the set in a style */}
      {!dress && <Rug at={[0.2, 3.4]} size={[0.9, 0.6]} wool="sage" />}
    </WithSet>
  );
}


function Bedroom({ dress = null, ...props }: SetProps & { dress?: Dress }) {
  const { D } = useRoomSize();
  if (dress) {
    const t = STYLE_TONES[dress];
    return (
      <WithSet
        {...props}
        code={
          <>
            <Box at={[0, 0.42, 0.22]} size={[1.2, 0.84, 0.4]} color={t.wood} rough={0.6} />
            <Box at={[-1.6, 0.003, 1.75]} size={[2.4, 0.006, 1.6]} color={t.rug} rough={1} />
            <Box at={[-1.72, 0.15, 1.1]} size={[1.7, 0.3, 2.1]} color={t.wood} />
            <Soft at={[-1.72, 0.4, 1.15]} size={[1.6, 0.22, 2.0]} color={t.sheet} r={0.07} />
            <Soft at={[-1.72, 0.5, 1.8]} size={[1.7, 0.06, 0.5]} color={t.throw} r={0.025} />
            <Box at={[-1.72, 0.6, 0.03]} size={[1.7, 1.2, 0.06]} color={t.head} />
            <Box at={[-2.68, 0.25, 0.24]} size={[0.45, 0.5, 0.4]} color={t.wood} />
          </>
        }
      />
    );
  }
  return (
    <WithSet
      {...props}
      code={
        <>
          {/* chest of drawers */}
          <Box at={[0, 0.42, 0.25]} size={[1.3, 0.8, 0.46]} color={C.oak} rough={0.6} />
          {[0.22, 0.44, 0.66].map((y) => <Box key={y} at={[0, y, 0.482]} size={[1.22, 0.008, 0.004]} color={C.walnut} />)}
          {[0.11, 0.33, 0.55, 0.74].map((y) => <Ball key={y} at={[0, y, 0.49]} r={0.016} color={C.brass} />)}
          <Cyl at={[-0.42, 0.92, 0.25]} r={0.05} h={0.2} color={C.walnut} />
          <Ball at={[-0.42, 1.08, 0.25]} r={0.11} color={C.glow} glow />
          <Box at={[0.36, 0.85, 0.25]} size={[0.26, 0.06, 0.2]} color={C.blush} />
          {/* bed, its head on the mirror wall */}
          <Box at={[-1.72, 0.2, 1.12]} size={[1.7, 0.3, 2.1]} color={C.oak} />
          <Soft at={[-1.72, 0.42, 1.17]} size={[1.64, 0.2, 2.0]} color={C.white} r={0.07} />
          <Soft at={[-1.72, 0.5, 1.57]} size={[1.7, 0.1, 1.2]} color={C.blush} r={0.045} />
          <Soft at={[-1.72, 0.75, 0.05]} size={[1.8, 1.0, 0.1]} color={C.sage} r={0.045} />
          <Soft at={[-2.12, 0.6, 0.4]} size={[0.6, 0.16, 0.36]} color={C.white} r={0.07} />
          <Soft at={[-1.32, 0.6, 0.4]} size={[0.6, 0.16, 0.36]} color={C.white} r={0.07} />
          <Box at={[-2.68, 0.25, 0.24]} size={[0.42, 0.5, 0.38]} color={C.oak} />
        </>
      }
    >
      <Ball at={[-2.68, 0.66, 0.24]} r={0.12} color={C.glow} glow />
      {/* curtains */}
      <Box at={[-2.15, 1.55, D - 0.07]} size={[0.5, 2.5, 0.08]} color={C.sky} />
      <Box at={[-0.05, 1.55, D - 0.07]} size={[0.5, 2.5, 0.08]} color={C.sky} />
      <Rug at={[-1.2, 2.55]} size={1.1} wool="ochre" />
    </WithSet>
  );
}

function Office({ dress = null, ...props }: SetProps & { dress?: Dress }) {
  const { W } = useRoomSize();
  const t = dress ? STYLE_TONES[dress] : null;
  return (
    <WithSet
      {...props}
      code={t ? (
        <>
          <Box at={[0, 0.37, 0.24]} size={[1.6, 0.74, 0.44]} color={t.wood} rough={0.6} />
          <Box at={[-1.4, 0.003, 4.35]} size={[2.2, 0.006, 1.6]} color={t.rug} rough={1} />
          <Table at={[-1.4, 0, 4.85]} size={[1.6, 0.75, 0.8]} color={C.oak} />
          <Box at={[W / 2 - 0.18, 1.0, 3.6]} size={[0.34, 2.0, 1.2]} color={C.walnut} rough={0.7} />
        </>
      ) : (
        <>
          {/* sideboard */}
          <Box at={[0, 0.38, 0.29]} size={[2.5, 0.66, 0.54]} color={C.walnut} rough={0.6} />
          <Box at={[-0.42, 0.38, 0.562]} size={[0.008, 0.6, 0.004]} color={C.ink} />
          <Box at={[0.42, 0.38, 0.562]} size={[0.008, 0.6, 0.004]} color={C.ink} />
          <Box at={[0.55, 0.75, 0.27]} size={[0.3, 0.07, 0.22]} color={C.sky} />
          <Box at={[0.55, 0.81, 0.27]} size={[0.26, 0.05, 0.2]} color={C.butter} />
          <Plant at={[-0.6, 0.71, 0.27]} s={0.36} kind="snake" pot={C.white} />
          {/* desk under the window, chair facing it */}
          <Table at={[-1.4, 0, 4.85]} size={[1.6, 0.75, 0.8]} color={C.oak} />
          <Box at={[-1.4, 0.92, 4.95]} size={[0.34, 0.24, 0.02]} color={C.ink} rough={0.4} />
          <Cyl at={[-1.4, 0.22, 4.05]} r={0.03} h={0.44} color={C.ink} metal={0.6} />
          <Soft at={[-1.4, 0.47, 4.05]} size={[0.5, 0.07, 0.5]} color={C.sage} r={0.03} />
          <Soft at={[-1.4, 0.8, 3.82]} size={[0.48, 0.52, 0.06]} color={C.sage} r={0.025} />
          {/* bookshelf on the side wall */}
          <Box at={[W / 2 - 0.18, 1.0, 3.6]} size={[0.34, 2.0, 1.2]} color={C.walnut} rough={0.7} />
          {[0.5, 1.0, 1.5].map((y, i) => <Box key={y} at={[W / 2 - 0.36, y + 0.16, 3.6]} size={[0.02, 0.3, 1.0]} color={[C.blush, C.sky, C.butter][i]} />)}
        </>
      )}
    >
      <Lamp at={[-2.6, 0, 3.7]} />
      {/* the rug: baked with the set in a style */}
      {!dress && <Rug at={[-1.4, 4.2]} size={1.1} wool="stone" />}
    </WithSet>
  );
}

/**
 * One styling station per mirror: a chair in front of each, the counter running the wall
 * (lib/placement.ts furnitureOf: 10 cm short of each end, its top at the room's surface).
 * clear: half a mirror's width, in m, when the mirrors stand on the counter: the bottles and
 * the comb move out of their way, and go where no room is left beside them.
 */
function Salon({ xs, clear = 0, dress = null, onSet, ...props }: SetProps & { xs: number[]; clear?: number; dress?: Dress }) {
  const t = dress ? STYLE_TONES[dress] : null;
  // the real styling chair, copied from the set under each mirror; the chair drawn in code stands
  // in until the set has faded in, and for a set file built before it had one (CON-128)
  const [shown, setShown] = useState(false);
  const onShown = useCallback((v: boolean) => { setShown(v); onSet?.(v); }, [onSet]);
  const chairs = useMemo(() => (props.set ? stationCopies(props.set.pieces, xs) : []), [props.set, xs]);
  const real = chairs.length > 0;
  const { W } = useRoomSize();
  const top = ROOMS.salon.surface / 100;
  const free = (x: number, r: number) => !clear || xs.every((m) => Math.abs(x - m) >= clear + r + 0.02);
  const aside = (x: number, side: number, near: number) => x + side * Math.max(near, clear ? clear + 0.06 : 0);
  return (
    <WithSet
      {...props}
      onSet={onShown}
      code={t ? (
        <>
          <Box at={[-1.4, 0.3, 4.95]} size={[2.0, 0.6, 0.85]} color={t.sheet} rough={0.9} />
          <Box at={[-1.4, 0.003, 4.0]} size={[2.4, 0.006, 1.6]} color={t.rug} rough={1} />
          <Box at={[2.2, 0.5, 5.12]} size={[1.2, 1.0, 0.5]} color={t.wood} rough={0.6} />
        </>
      ) : (
        <>
          {/* waiting sofa under the window, reception, lounge chair, plant */}
          <Soft at={[-1.5, 0.24, 4.85]} size={[1.9, 0.3, 0.6]} color={C.blush} r={0.06} />
          <Soft at={[-1.5, 0.62, 5.12]} size={[1.9, 0.5, 0.14]} color={C.blush} r={0.06} />
          <Box at={[2.2, 0.52, 4.7]} size={[1.2, 1.04, 0.55]} color={C.walnut} rough={0.6} />
          <Soft at={[-2.5, 0.4, 3.4]} size={[0.7, 0.12, 0.7]} color={C.walnut} r={0.04} />
          <Soft at={[-2.8, 0.7, 3.4]} size={[0.1, 0.6, 0.7]} color={C.walnut} r={0.04} />
          <Plant at={[2.7, 0, 3.4]} s={0.8} />
        </>
      )}
    >
      <Box at={[0, top - 0.0225, 0.17]} size={[W - 0.2, 0.045, 0.32]} color={C.walnut} rough={0.5} />
      <Box at={[0, (top - 0.045) / 2, 0.05]} size={[W - 0.2, top - 0.045, 0.06]} color={C.walnut} rough={0.6} />
      {xs.map((x, i) => {
        const tall = aside(x, -1, 0.22), short = aside(x, -1, 0.13) + (clear ? -0.09 : 0), comb = aside(x, 1, 0.2) + (clear ? 0.04 : 0);
        return (
        <group key={i}>
          {free(tall, 0.035) && <Cyl at={[tall, top + 0.08, 0.17]} r={0.035} h={0.16} color={[C.blush, C.sky, C.butter, C.sage][i % 4]} />}
          {free(short, 0.028) && <Cyl at={[short, top + 0.06, 0.2]} r={0.028} h={0.12} color={C.white} />}
          {free(comb, 0.1) && <Box at={[comb, top + 0.015, 0.17]} size={[0.2, 0.03, 0.12]} color={C.ink} />}
          {/* the chair drawn in code, until the real one has faded in */}
          {(!real || !shown) && <>
          <Cyl at={[x, 0.02, 1.05]} r={0.28} h={0.04} color={C.ink} metal={0.7} rough={0.4} />
          <Cyl at={[x, 0.24, 1.05]} r={0.04} h={0.42} color={C.brass} metal={1} rough={0.35} />
          <Soft at={[x, 0.5, 1.05]} size={[0.52, 0.12, 0.5]} color={C.ink} r={0.05} />
          <Soft at={[x, 0.8, 1.29]} size={[0.5, 0.5, 0.08]} color={C.ink} r={0.035} />
          <Box at={[x - 0.28, 0.66, 1.05]} size={[0.05, 0.05, 0.42]} color={C.brass} rough={0.4} />
          <Box at={[x + 0.28, 0.66, 1.05]} size={[0.05, 0.05, 0.42]} color={C.brass} rough={0.4} />
          </>}
        </group>
        );
      })}
      {chairs.map((o) => <primitive key={o.uuid} object={o} />)}
      {/* globe lights above the stations */}
      {[-2.2, -1.1, 0, 1.1, 2.2].map((x) => <Ball key={x} at={[x, 2.62, 0.22]} r={0.085} color={C.glow} glow />)}
      <Box name={LAMP_RAIL} at={[0, 2.72, 0.2]} size={[4.8, 0.03, 0.05]} color={C.brass} rough={0.4} />
    </WithSet>
  );
}

/** Where the mirror wall's furniture may stand, best first, in m: seen in the first view, else further out (CON-201). */
const SHOP_WALL = [
  { at: [1.7, -1.7, 2.05, -2.05, 2.2, -2.2], half: RAIL_HALF },
  { at: [-1.15, -1.6, -2.3, 1.25, 2.3], half: SHELF_HALF },
];

/**
 * The shop. xs: centre of each mirror on the mirror wall, half: half a mirror's width, in m. The
 * rail and the shelf on that wall step aside for the mirrors, or hide when no room is left.
 */
function Shop({ xs, half, ...props }: SetProps & { xs: number[]; half: number }) {
  const { W } = useRoomSize();
  const clothes = [C.blush, C.sky, C.butter, C.sage, C.white, C.ink];
  const [rail, shelf] = useMemo(() => aside(SHOP_WALL, xs.map((x) => ({ x, half })), W), [xs, half, W]);
  return (
    <WithSet
      {...props}
      code={
        <>
          {/* a stool to try shoes on */}
          <Cyl at={[0.85, 0.22, 0.9]} r={0.2} h={0.45} color={C.walnut} />
          {/* counter at the back, shelving on the left wall, plant */}
          <Box at={[2.1, 0.5, 4.75]} size={[0.6, 1.0, 0.45]} color={C.oak} rough={0.6} />
          {[0.9, 1.4, 1.9].map((y) => <Box key={y} at={[-W / 2 + 0.25, y, 2.6]} size={[0.45, 0.035, 1.5]} color={C.ink} rough={0.5} />)}
          {[0.9, 1.4, 1.9].map((y, i) => <Box key={y} at={[-W / 2 + 0.25, y + 0.09, 2.3 + i * 0.3]} size={[0.26, 0.14, 0.36]} color={clothes[i]} />)}
          <Plant at={[2.6, 0, 1.8]} s={0.8} />
          {/* display shelves at the front of the left wall */}
          {[0.35, 0.8, 1.25, 1.7].map((y) => <Box key={y} at={[-W / 2 + 0.2, y, 0.95]} size={[0.36, 0.03, 0.9]} color={C.oak} rough={0.6} />)}
          {[0.5, 1.4].map((z) => <Box key={z} at={[-W / 2 + 0.2, 0.85, z]} size={[0.36, 1.7, 0.03]} color={C.oak} rough={0.6} />)}
        </>
      }
    >
      {/* on the mirror wall, wherever the mirrors leave room */}
      {rail !== null && <ClothesRail x={rail} />}
      {shelf !== null && <FoldedShelf x={shelf} />}
      <Rug at={[0, 1.6]} size={1.3} wool="stone" />
      {/* fitting room curtain at the back */}
      <Box at={[-2.2, 1.1, 4.9]} size={[1.1, 2.2, 0.06]} color={C.sage} />
      <Box at={[-2.2, 2.24, 4.9]} size={[1.3, 0.04, 0.08]} color={C.brass} rough={0.4} />
    </WithSet>
  );
}

// ── one entry per room ──────────────────────────────────────

type Mood = { ambient: number; sun: number; tint: string };
const LOOK: Record<RoomId, { window: WindowKind; mood: Mood }> = {
  living: { window: "single", mood: { ambient: 0.6, sun: 1.8, tint: "#fff4e2" } },
  hall: { window: "small", mood: { ambient: 0.65, sun: 1.5, tint: "#fff1dc" } },
  bath: { window: "small", mood: { ambient: 0.7, sun: 1.6, tint: "#f1f6fb" } },
  bedroom: { window: "single", mood: { ambient: 0.55, sun: 1.5, tint: "#ffeeda" } },
  office: { window: "single", mood: { ambient: 0.65, sun: 1.8, tint: "#fbf7ef" } },
  salon: { window: "wide", mood: { ambient: 0.75, sun: 1.9, tint: "#ffffff" } },
  shop: { window: "wide", mood: { ambient: 0.75, sun: 1.9, tint: "#fffaf2" } },
};

export const moodOf = (room: RoomId) => LOOK[room].mood;

/**
 * The room around the mirror. xs: centre of each mirror, in metres; clear: half a mirror's width,
 * in metres, when it stands on the furniture (0 when it hangs); half: half its width, in metres, either way. setUrl: the room's real
 * furniture set to load (lib/roomSet.ts), null to stay on the code room; standUrl: the lite set it
 * refines, kept on screen while it loads (CON-355); onSet: whether it shows.
 */
export function Room({ room, wall, floor, decor = "styled", style = "moderne", light = DAY_LIGHT, xs, clear = 0, half = 0.5, setUrl = null, standUrl = null, onSet, stands = NONE }: {
  room: RoomId; wall: string; floor: FloorId; decor?: DecorId; style?: StyleId; light?: RoomLight; xs: number[]; clear?: number; half?: number; setUrl?: string | null; standUrl?: string | null; onSet?: (shown: boolean) => void; stands?: Stands;
}) {
  const look = LOOK[room];
  // the set joins the room once the graphics card is ready to draw it (warm.ts), fading and then solid.
  // It used to be handed over in one go, on the frame it first showed, and the page froze for it
  const get = useThree((s) => s.get);
  const straight = useRef(false), toScreen = useContext(Straight);
  useEffect(() => { straight.current = toScreen; }, [toScreen]);
  const warm = useCallback((s: RoomSet, live: () => boolean) => {
    const { gl, scene, camera } = get(), mats = materialsOf(s.pieces);
    return warmPieces(gl, scene, camera, s.pieces, mats.map((e) => e.m), straight.current, [() => fadeTo(mats, 0), () => fadeTo(mats, 1)], live);
  }, [get]);
  const set = useRoomSet(setUrl, setUrl ? roomProbeUrl(room, style) : null, standUrl, warm);
  const shown = setStyle(room, style);
  const dress = shown === "moderne" ? null : shown;
  return (
    <LightCtx.Provider value={light}>
    <DecorCtx.Provider value={decor}>
    <Taken.Provider value={stands}>
    <Shell wall={wall} floor={floor} window={look.window} dress={dress}>
      {room === "living" && (dress === "riad" ? <RiadLiving set={set} onSet={onSet} />
        : dress === "japandi" ? <JapandiLiving set={set} onSet={onSet} />
        : dress === "minimal" ? <MinimalLiving set={set} onSet={onSet} />
        : <Living set={set} onSet={onSet} />)}
      {room === "hall" && <Hall set={set} onSet={onSet} dress={dress} />}
      {room === "bath" && <Bath set={set} onSet={onSet} dress={dress} />}
      {room === "bedroom" && <Bedroom set={set} onSet={onSet} dress={dress} />}
      {room === "office" && <Office set={set} onSet={onSet} dress={dress} />}
      {room === "salon" && <Salon xs={xs} clear={clear} set={set} onSet={onSet} dress={dress} />}
      {room === "shop" && <Shop xs={xs} half={half} set={set} onSet={onSet} />}
    </Shell>
    </Taken.Provider>
    </DecorCtx.Provider>
    </LightCtx.Provider>
  );
}
