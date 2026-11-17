"use client";

import { type ReactNode, useEffect, useMemo } from "react";
import * as THREE from "three";
import { ROOM_SIZE, type RoomId } from "@/lib/rooms";

// Every room is the same box, in metres. The mirror hangs on the wall at
// z = 0 and reflects what is behind the camera, so each room is furnished at
// the back too: that is what shows up in the glass.
const W = ROOM_SIZE.width / 100, H = ROOM_SIZE.height / 100, D = ROOM_SIZE.depth / 100;

export const C = {
  white: "#f6f3ee", blush: "#f1c4b8", sage: "#b9cdaa", sky: "#bcd6e6", butter: "#f3dc94",
  walnut: "#6f4a33", oak: "#c9a77c", ink: "#2b2420", brass: "#b8935a", stone: "#d9d5ce", glow: "#ffe7b3",
};

type V3 = [number, number, number];

export function Box({ at, size, color, rough = 0.85, rot }: { at: V3; size: V3; color: string; rough?: number; rot?: V3 }) {
  return (
    <mesh position={at} rotation={rot} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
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

export function Ball({ at, r, color, glow = false }: { at: V3; r: number; color: string; glow?: boolean }) {
  return (
    <mesh position={at} castShadow={!glow}>
      <sphereGeometry args={[r, 24, 16]} />
      {glow ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} roughness={0.9} />}
    </mesh>
  );
}

function Plant({ at, s = 1 }: { at: V3; s?: number }) {
  const [x, y, z] = at;
  return (
    <group>
      <Cyl at={[x, y + 0.2 * s, z]} r={0.17 * s} h={0.4 * s} color={C.butter} />
      <Ball at={[x, y + 0.74 * s, z]} r={0.32 * s} color={C.sage} />
      <Ball at={[x + 0.17 * s, y + 1.04 * s, z + 0.06]} r={0.23 * s} color={C.sage} />
      <Ball at={[x - 0.13 * s, y + 1.1 * s, z - 0.06]} r={0.25 * s} color={C.sage} />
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

// ── floors ──────────────────────────────────────────────────

type FloorKind = "wood" | "tile" | "checker" | "concrete";

function floorTexture(kind: FloorKind): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  if (kind === "wood") {
    g.fillStyle = "#d6bf9d"; g.fillRect(0, 0, size, size);
    for (let row = 0; row < 8; row++) {
      const y = row * 64;
      g.fillStyle = row % 2 ? "rgba(255,255,255,0.05)" : "rgba(90,60,30,0.05)"; g.fillRect(0, y, size, 64);
      g.fillStyle = "rgba(90,60,30,0.28)"; g.fillRect(0, y, size, 2);
      g.fillRect((row * 197) % size, y, 2, 64);
    }
  } else if (kind === "tile") {
    g.fillStyle = "#e8e6e1"; g.fillRect(0, 0, size, size);
    g.fillStyle = "rgba(120,125,130,0.35)";
    for (let i = 0; i < 4; i++) { g.fillRect(i * 128, 0, 3, size); g.fillRect(0, i * 128, size, 3); }
  } else if (kind === "checker") {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? "#3a3532" : "#efe9df"; g.fillRect(i * 128, j * 128, 128, 128);
    }
  } else {
    g.fillStyle = "#cfcbc4"; g.fillRect(0, 0, size, size);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function useFloor(kind: FloorKind, repeat: number) {
  const texture = useMemo(() => {
    const t = floorTexture(kind);
    t.repeat.set(repeat, repeat * (D / W));
    return t;
  }, [kind, repeat]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

// ── the shell: walls, floor, ceiling, window ────────────────

type WindowKind = "single" | "wide" | "small";
type ShellProps = { wall: string; floor: FloorKind; repeat?: number; window: WindowKind; evening: boolean; children?: ReactNode };

const WINDOWS: Record<WindowKind, { at: [number, number]; size: [number, number]; bars: number }> = {
  single: { at: [-1.1, 1.65], size: [1.5, 1.7], bars: 2 },
  wide: { at: [0, 1.5], size: [4.4, 2.2], bars: 4 },
  small: { at: [1.6, 2.05], size: [0.9, 0.7], bars: 1 },
};

function Shell({ wall, floor, repeat = 3, window: kind, evening, children }: ShellProps) {
  const map = useFloor(floor, repeat);
  const win = WINDOWS[kind];
  const side = (x: number, ry: number) => (
    <mesh position={[x, H / 2, D / 2]} rotation={[0, ry, 0]} receiveShadow>
      <planeGeometry args={[D, H]} />
      <meshStandardMaterial color={wall} roughness={0.95} />
    </mesh>
  );
  return (
    <group>
      <mesh position={[0, H / 2, 0]} receiveShadow>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial color={wall} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0, D / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={map} roughness={floor === "wood" ? 0.7 : 0.45} />
      </mesh>
      <mesh position={[0, H, D / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshBasicMaterial color={evening ? "#bdb6ab" : "#f3efe8"} />
      </mesh>
      {side(-W / 2, Math.PI / 2)}
      {side(W / 2, -Math.PI / 2)}
      <mesh position={[0, H / 2, D]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial color={wall} roughness={0.95} />
      </mesh>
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
      <Box at={[x, 0.24, z]} size={[2.1, 0.3, 0.85]} color={color} />
      <Box at={[x, 0.62, z + 0.36]} size={[2.1, 0.55, 0.2]} color={color} />
      <Box at={[x - 0.98, 0.42, z]} size={[0.2, 0.5, 0.85]} color={color} />
      <Box at={[x + 0.98, 0.42, z]} size={[0.2, 0.5, 0.85]} color={color} />
      <Box at={[x - 0.45, 0.52, z + 0.08]} size={[0.42, 0.4, 0.14]} color={C.butter} />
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
      <Table at={[0, 0, 0.19]} size={[1.3, 0.8, 0.34]} />
      <Cyl at={[-0.42, 0.9, 0.2]} r={0.07} h={0.2} color={C.butter} />
      <Box at={[0.38, 0.83, 0.2]} size={[0.3, 0.05, 0.22]} color={C.sky} />
      <Sofa at={[0.9, 0, 4.5]} />
      <Rug at={[0.4, 0.006, 3]} r={1.25} color={C.sage} />
      <Lamp at={[2.35, 0, 4.4]} />
      <Plant at={[-2.3, 0, 3.9]} />
    </>
  );
}

function Hall() {
  return (
    <>
      <Table at={[0, 0, 0.17]} size={[1.1, 0.8, 0.3]} color={C.oak} />
      <Box at={[0, 0.66, 0.17]} size={[1.02, 0.12, 0.26]} color={C.oak} rough={0.6} />
      <Cyl at={[0.36, 0.91, 0.17]} r={0.06} h={0.22} color={C.blush} />
      <Box at={[-0.3, 0.815, 0.17]} size={[0.28, 0.03, 0.18]} color={C.brass} rough={0.4} />
      {/* coat pegs, and a coat */}
      <Box at={[2.1, 1.75, 0.02]} size={[1.1, 0.07, 0.03]} color={C.walnut} />
      {[1.7, 2.1, 2.5].map((x) => <Cyl key={x} at={[x, 1.75, 0.07]} r={0.02} h={0.1} color={C.brass} rot={[Math.PI / 2, 0, 0]} metal={0.8} rough={0.4} />)}
      <Box at={[2.1, 1.28, 0.1]} size={[0.42, 0.9, 0.12]} color={C.sage} />
      <Box at={[2.2, 0.22, 0.3]} size={[1.0, 0.44, 0.38]} color={C.oak} />
      {/* the front door, on the far wall */}
      <Box at={[1.4, 1.05, D - 0.04]} size={[0.95, 2.1, 0.06]} color={C.walnut} rough={0.6} />
      <Ball at={[1.05, 1.02, D - 0.1]} r={0.035} color={C.brass} />
      <Box at={[0.3, 0.008, 2.9]} size={[1.1, 0.012, 3.2]} color={C.blush} />
      <Cyl at={[2.5, 0.3, 4.9]} r={0.14} h={0.6} color={C.sky} />
      <Plant at={[-2.3, 0, 4.6]} s={0.9} />
    </>
  );
}

function Bath() {
  return (
    <>
      {/* tiles half-way up the mirror wall */}
      <Box at={[0, 0.6, 0.006]} size={[W, 1.2, 0.012]} color={C.white} rough={0.25} />
      {Array.from({ length: 19 }, (_, i) => <Box key={i} at={[-W / 2 + (i + 1) * 0.3, 0.6, 0.0125]} size={[0.006, 1.2, 0.002]} color={C.stone} />)}
      {[0.3, 0.6, 0.9].map((y) => <Box key={y} at={[0, y, 0.0125]} size={[W, 0.006, 0.002]} color={C.stone} />)}
      {/* vanity, basin and tap */}
      <Box at={[0, 0.45, 0.27]} size={[1.25, 0.72, 0.5]} color={C.oak} rough={0.6} />
      <Box at={[0, 0.83, 0.27]} size={[1.3, 0.04, 0.54]} color={C.white} rough={0.3} />
      <Box at={[0, 0.45, 0.525]} size={[0.012, 0.6, 0.006]} color={C.walnut} />
      <Cyl at={[0, 0.91, 0.3]} r={0.21} h={0.12} color={C.white} rough={0.2} />
      <Cyl at={[0, 0.965, 0.06]} r={0.014} h={0.23} color={C.brass} metal={1} rough={0.3} />
      <Box at={[0, 1.07, 0.12]} size={[0.024, 0.02, 0.14]} color={C.brass} rough={0.3} />
      <Cyl at={[0.45, 0.92, 0.2]} r={0.035} h={0.14} color={C.sage} />
      {/* towel on its rail */}
      <Box at={[1.35, 1.2, 0.05]} size={[0.5, 0.02, 0.02]} color={C.brass} rough={0.4} />
      <Box at={[1.35, 0.95, 0.06]} size={[0.4, 0.5, 0.03]} color={C.blush} />
      {/* bathtub and shower screen, at the back */}
      <Box at={[-1.4, 0.3, 4.75]} size={[1.9, 0.6, 0.85]} color={C.white} rough={0.25} />
      <Box at={[-1.4, 0.61, 4.75]} size={[1.7, 0.02, 0.66]} color={C.sky} rough={0.1} />
      <mesh position={[1.9, 1.05, 4.5]}>
        <boxGeometry args={[0.02, 2.1, 1.5]} />
        <meshStandardMaterial color="#dfeaf0" transparent opacity={0.35} roughness={0.1} />
      </mesh>
      <Box at={[0.2, 0.008, 3.4]} size={[0.9, 0.014, 0.6]} color={C.sage} />
      <Plant at={[2.5, 0, 2.9]} s={0.7} />
    </>
  );
}

function Bedroom() {
  return (
    <>
      {/* chest of drawers */}
      <Box at={[0, 0.42, 0.25]} size={[1.3, 0.8, 0.46]} color={C.oak} rough={0.6} />
      {[0.22, 0.44, 0.66].map((y) => <Box key={y} at={[0, y, 0.482]} size={[1.22, 0.008, 0.004]} color={C.walnut} />)}
      {[0.11, 0.33, 0.55, 0.74].map((y) => <Ball key={y} at={[0, y, 0.49]} r={0.016} color={C.brass} />)}
      <Cyl at={[-0.42, 0.92, 0.25]} r={0.05} h={0.2} color={C.walnut} />
      <Ball at={[-0.42, 1.08, 0.25]} r={0.11} color={C.glow} glow />
      <Box at={[0.36, 0.85, 0.25]} size={[0.26, 0.06, 0.2]} color={C.blush} />
      {/* bed, at the back */}
      <Box at={[0.2, 0.2, 4.2]} size={[1.7, 0.3, 2.1]} color={C.oak} />
      <Box at={[0.2, 0.42, 4.15]} size={[1.64, 0.2, 2.0]} color={C.white} />
      <Box at={[0.2, 0.5, 3.75]} size={[1.68, 0.1, 1.2]} color={C.blush} />
      <Box at={[0.2, 0.75, D - 0.08]} size={[1.8, 1.0, 0.1]} color={C.sage} />
      <Box at={[-0.2, 0.58, 4.85]} size={[0.6, 0.14, 0.36]} color={C.white} />
      <Box at={[0.6, 0.58, 4.85]} size={[0.6, 0.14, 0.36]} color={C.white} />
      <Box at={[-1.05, 0.25, 4.95]} size={[0.42, 0.5, 0.38]} color={C.oak} />
      <Ball at={[-1.05, 0.66, 4.95]} r={0.12} color={C.glow} glow />
      {/* curtains */}
      <Box at={[-2.15, 1.55, D - 0.07]} size={[0.5, 2.5, 0.08]} color={C.sky} />
      <Box at={[-0.05, 1.55, D - 0.07]} size={[0.5, 2.5, 0.08]} color={C.sky} />
      <Rug at={[0.2, 0.006, 2.9]} r={1.1} color={C.butter} />
    </>
  );
}

function Office() {
  return (
    <>
      {/* sideboard */}
      <Box at={[0, 0.38, 0.23]} size={[1.7, 0.66, 0.42]} color={C.walnut} rough={0.6} />
      <Box at={[-0.28, 0.38, 0.442]} size={[0.008, 0.6, 0.004]} color={C.ink} />
      <Box at={[0.28, 0.38, 0.442]} size={[0.008, 0.6, 0.004]} color={C.ink} />
      <Box at={[0.55, 0.75, 0.23]} size={[0.3, 0.07, 0.22]} color={C.sky} />
      <Box at={[0.55, 0.81, 0.23]} size={[0.26, 0.05, 0.2]} color={C.butter} />
      <Plant at={[-0.6, 0.71, 0.23]} s={0.36} />
      {/* desk, chair and screen at the back */}
      <Table at={[0.3, 0, 4.2]} size={[1.7, 0.74, 0.8]} color={C.oak} />
      <Box at={[0.3, 1.02, 4.42]} size={[0.62, 0.38, 0.03]} color={C.ink} rough={0.4} />
      <Cyl at={[0.3, 0.8, 4.42]} r={0.02} h={0.12} color={C.ink} />
      <Cyl at={[0.3, 0.22, 3.5]} r={0.03} h={0.44} color={C.ink} metal={0.6} />
      <Box at={[0.3, 0.47, 3.5]} size={[0.5, 0.07, 0.5]} color={C.sage} />
      <Box at={[0.3, 0.8, 3.27]} size={[0.48, 0.52, 0.06]} color={C.sage} />
      {/* bookshelf on the side wall */}
      <Box at={[W / 2 - 0.18, 1.0, 3.6]} size={[0.34, 2.0, 1.2]} color={C.walnut} rough={0.7} />
      {[0.5, 1.0, 1.5].map((y, i) => <Box key={y} at={[W / 2 - 0.36, y + 0.16, 3.6]} size={[0.02, 0.3, 1.0]} color={[C.blush, C.sky, C.butter][i]} />)}
      <Lamp at={[-2.3, 0, 4.6]} />
      <Rug at={[0.3, 0.006, 3.6]} r={1.3} color={C.stone} />
    </>
  );
}

/** One styling station per mirror: a chair in front of each. */
function Salon({ xs }: { xs: number[] }) {
  return (
    <>
      <Box at={[0, 0.8, 0.17]} size={[5.6, 0.045, 0.32]} color={C.walnut} rough={0.5} />
      <Box at={[0, 0.5, 0.05]} size={[5.6, 0.6, 0.06]} color={C.walnut} rough={0.6} />
      {xs.map((x, i) => (
        <group key={i}>
          <Cyl at={[x - 0.22, 0.9, 0.17]} r={0.035} h={0.16} color={[C.blush, C.sky, C.butter, C.sage][i % 4]} />
          <Cyl at={[x - 0.13, 0.88, 0.2]} r={0.028} h={0.12} color={C.white} />
          <Box at={[x + 0.2, 0.84, 0.17]} size={[0.2, 0.03, 0.12]} color={C.ink} />
          {/* the chair */}
          <Cyl at={[x, 0.02, 1.05]} r={0.28} h={0.04} color={C.ink} metal={0.7} rough={0.4} />
          <Cyl at={[x, 0.24, 1.05]} r={0.04} h={0.42} color={C.brass} metal={1} rough={0.35} />
          <Box at={[x, 0.5, 1.05]} size={[0.52, 0.12, 0.5]} color={C.ink} rough={0.5} />
          <Box at={[x, 0.8, 1.29]} size={[0.5, 0.5, 0.08]} color={C.ink} rough={0.5} />
          <Box at={[x - 0.28, 0.66, 1.05]} size={[0.05, 0.05, 0.42]} color={C.brass} rough={0.4} />
          <Box at={[x + 0.28, 0.66, 1.05]} size={[0.05, 0.05, 0.42]} color={C.brass} rough={0.4} />
        </group>
      ))}
      {/* globe lights above the stations */}
      {[-2.2, -1.1, 0, 1.1, 2.2].map((x) => <Ball key={x} at={[x, 2.62, 0.22]} r={0.085} color={C.glow} glow />)}
      <Box at={[0, 2.72, 0.2]} size={[4.8, 0.03, 0.05]} color={C.brass} rough={0.4} />
      {/* waiting bench and reception, at the back */}
      <Box at={[-1.5, 0.24, 4.85]} size={[1.9, 0.3, 0.6]} color={C.blush} />
      <Box at={[-1.5, 0.62, 5.12]} size={[1.9, 0.5, 0.14]} color={C.blush} />
      <Box at={[1.9, 0.52, 4.5]} size={[1.2, 1.04, 0.5]} color={C.walnut} rough={0.6} />
      <Box at={[1.9, 1.06, 4.5]} size={[1.3, 0.04, 0.58]} color={C.white} rough={0.3} />
      <Plant at={[2.7, 0, 3.4]} s={0.8} />
    </>
  );
}

function Shop() {
  const clothes = [C.blush, C.sky, C.butter, C.sage, C.white, C.ink];
  return (
    <>
      {/* clothes rail on the mirror wall */}
      <Cyl at={[2.05, 1.6, 0.3]} r={0.014} h={1.5} color={C.brass} metal={1} rough={0.35} rot={[0, 0, Math.PI / 2]} />
      <Cyl at={[1.32, 0.8, 0.3]} r={0.014} h={1.6} color={C.brass} metal={1} rough={0.35} />
      <Cyl at={[2.78, 0.8, 0.3]} r={0.014} h={1.6} color={C.brass} metal={1} rough={0.35} />
      {clothes.map((color, i) => <Box key={i} at={[1.5 + i * 0.22, 1.16, 0.3]} size={[0.05, 0.8 - (i % 3) * 0.12, 0.42]} color={color} />)}
      {/* a pouf to try shoes on */}
      <Cyl at={[-1.5, 0.2, 0.9]} r={0.3} h={0.4} color={C.blush} />
      <Rug at={[0, 0.006, 1.6]} r={1.3} color={C.stone} />
      {/* fitting room, counter and shelves at the back */}
      <Box at={[-2.2, 1.1, 4.9]} size={[1.1, 2.2, 0.06]} color={C.sage} />
      <Box at={[-2.2, 2.24, 4.9]} size={[1.3, 0.04, 0.08]} color={C.brass} rough={0.4} />
      <Box at={[1.7, 0.5, 4.3]} size={[1.5, 1.0, 0.55]} color={C.oak} rough={0.6} />
      <Box at={[1.7, 1.02, 4.3]} size={[1.6, 0.04, 0.62]} color={C.white} rough={0.3} />
      {[0.9, 1.4, 1.9].map((y) => <Box key={y} at={[-W / 2 + 0.17, y, 2.6]} size={[0.32, 0.035, 1.6]} color={C.oak} />)}
      {[0.9, 1.4, 1.9].map((y, i) => <Box key={y} at={[-W / 2 + 0.17, y + 0.09, 2.3 + i * 0.3]} size={[0.26, 0.14, 0.36]} color={clothes[i]} />)}
      <Plant at={[2.6, 0, 1.8]} s={0.8} />
    </>
  );
}

// ── one entry per room ──────────────────────────────────────

type Mood = { ambient: number; sun: number; tint: string };
const LOOK: Record<RoomId, { floor: FloorKind; repeat?: number; window: WindowKind; mood: Mood }> = {
  living: { floor: "wood", window: "single", mood: { ambient: 0.6, sun: 1.8, tint: "#fff4e2" } },
  hall: { floor: "wood", window: "small", mood: { ambient: 0.65, sun: 1.5, tint: "#fff1dc" } },
  bath: { floor: "tile", repeat: 5, window: "small", mood: { ambient: 0.7, sun: 1.6, tint: "#f1f6fb" } },
  bedroom: { floor: "wood", window: "single", mood: { ambient: 0.55, sun: 1.5, tint: "#ffeeda" } },
  office: { floor: "wood", window: "single", mood: { ambient: 0.65, sun: 1.8, tint: "#fbf7ef" } },
  salon: { floor: "checker", repeat: 3, window: "wide", mood: { ambient: 0.75, sun: 1.9, tint: "#ffffff" } },
  shop: { floor: "concrete", window: "wide", mood: { ambient: 0.75, sun: 1.9, tint: "#fffaf2" } },
};

export const moodOf = (room: RoomId) => LOOK[room].mood;

/** The room around the mirror. xs: centre of each mirror, in metres. */
export function Room({ room, wall, evening, xs }: { room: RoomId; wall: string; evening: boolean; xs: number[] }) {
  const look = LOOK[room];
  return (
    <Shell wall={wall} floor={look.floor} repeat={look.repeat} window={look.window} evening={evening}>
      {room === "living" && <Living />}
      {room === "hall" && <Hall />}
      {room === "bath" && <Bath />}
      {room === "bedroom" && <Bedroom />}
      {room === "office" && <Office />}
      {room === "salon" && <Salon xs={xs} />}
      {room === "shop" && <Shop />}
    </Shell>
  );
}
