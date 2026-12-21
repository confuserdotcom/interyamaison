"use client";

import { BEVEL_DROP, bevelStrip } from "@/lib/bevel";
import { TEXTURE_SPAN, along, unwrap } from "@/lib/frameUV";
import { FRONT_GLOW, FRONT_STRIP, fair, glowBand, ledLevels, lightColors, ringBand } from "@/lib/glow";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { DOUBLE_GAP, FRAME_DEPTH, FRAME_WIDTH, type MirrorSpec, RAISE, type ToneId, glassDepth, hasPanel, isOpen, offset, outerOutline, perimeter, placement, shapeOutline, spacerPoints } from "@/lib/mirror";
import { RAIL_DEPTH, RAIL_HEIGHT, SHADOW_DROP, SHADOW_REACH, hanger, standoffShade } from "@/lib/hanger";
import { isMitred, mitres } from "@/lib/mitre";
import { REST, nudge, pendulumLength, step, swingDt } from "@/lib/pendulum";
import type { Pt } from "@/lib/sketch";
import type { FrameId, GlassId } from "@/lib/site";
import { type FinishId, type Real, useReal } from "./materials";
import { MirrorGlass } from "./MirrorGlass";
import { useAddedLight } from "./addedLight";

const FRAME: Record<FrameId, { color: string; metalness: number; roughness: number }> = {
  brass: { color: "#b8935a", metalness: 1, roughness: 0.32 },
  oak: { color: "#c9a77c", metalness: 0, roughness: 0.7 },
  walnut: { color: "#6f4a33", metalness: 0, roughness: 0.62 },
  // powder coat: a satin paint on metal, not a polished metal
  black: { color: "#1f1c1a", metalness: 0.15, roughness: 0.62 },
};
/** m: how far in front of the glass the front LEDs' room light sits; further out, its pool on the wall and counter is wider and softer */
const FRONT_THROW = 0.6;
/** candela per metre of LED at full `room` level */
const ROOM_LIGHT = 0.4;
const TINT: Record<GlassId, string> = { clear: "#ffffff", bronze: "#e0b98c", smoked: "#8f8a86" };
export const TONE: Record<ToneId, string> = { warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff" };

/** points round a drawn outline */
const SMOOTH = 240;
/** m: the frame opening is 2 mm inside the outline; the pane stops a little further in */
const PANE_INSET = 0.003;

/** A colour brighter than white, so the glow pass treats it as a light. */
const hot = (color: string, k: number) => new THREE.Color(color).multiplyScalar(k);

/** the scanned finish a frame wears, fetched with the studio light (materials.ts) */
const finishOf = (frame: FrameId): FinishId | null => (frame === "brass" ? "brushed" : frame === "oak" || frame === "walnut" ? frame : null);

/** How each frame wears its real finish once it has arrived; black stays a plain powder coat. */
function frameMaterial(frame: FrameId, real: Real | null) {
  const base = FRAME[frame];
  if (!real) return base;
  if (frame === "brass") return { ...base, ...real.brushed, roughness: 0.75, normalScale: new THREE.Vector2(0.35, 0.35), envMap: real.studio, envMapIntensity: 1.1 };
  // the scan carries the wood's colour; walnut is darkened a touch to read as walnut next to oak
  if (frame === "oak") return { ...base, ...real.oak, color: "#ffffff", roughness: 1, normalScale: new THREE.Vector2(0.6, 0.6), envMap: real.studio, envMapIntensity: 0.6 };
  if (frame === "walnut") return { ...base, ...real.walnut, color: "#9c7c66", roughness: 1, normalScale: new THREE.Vector2(0.6, 0.6), envMap: real.studio, envMapIntensity: 0.4 };
  return { ...base, envMap: real.studio, envMapIntensity: 0.7 };
}

/** Texture coordinates that run along the moulding, so grain and brushing turn the corners with it. */
function mouldingUV(o: Pt[]): THREE.UVGenerator {
  const { at, length } = along(o);
  const k = 1 / TEXTURE_SPAN;
  const uv = (u: number, v: number) => new THREE.Vector2(u * k, v * k);
  return {
    generateTopUV(_g, v, a, b, c) {
      const pts = [a, b, c].map((i) => at(v[i * 3], v[i * 3 + 1]));
      const us = unwrap(pts.map((p) => p[0]), length);
      return pts.map((p, i) => uv(us[i], p[1]));
    },
    generateSideWallUV(_g, v, a, b, c, d) {
      const pts = [a, b, c, d].map((i) => [at(v[i * 3], v[i * 3 + 1])[0], v[i * 3 + 2]]);
      const us = unwrap(pts.map((p) => p[0]), length);
      return pts.map((p, i) => uv(us[i], p[1]));
    },
  };
}

const v2 = (pts: Pt[]) => pts.map(([x, y]) => new THREE.Vector2(x, y));
const toShape = (pts: Pt[]) => new THREE.Shape(v2(pts));
/** The band between two outlines. */
/** a band of rings round an outline, its strength as vertex colours */
const band = (o: Pt[], rings: [number, number][]) => {
  const b = ringBand(o, rings);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(b.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from(Array.from(b.strength).flatMap((k) => [k, k, k])), 3));
  g.setIndex(b.index);
  return g;
};

export type Kick = { id: number; push: number };

/**
 * The layer for light that sits in the glass itself (the front LED band).
 * The view's camera sees it; the mirror's reflection camera only sees layer
 * 0, so the glass never reflects its own band (that showed as a second,
 * blocky copy of the line just inside it).
 */
export const IN_GLASS_LAYER = 1;
const inGlass = (m: THREE.Mesh | null) => { m?.layers.set(IN_GLASS_LAYER); };

type Props = {
  spec: MirrorSpec;
  /** centre, in metres from the middle of the wall */
  x: number;
  /** how far above the set's bottom edge this mirror sits, in metres */
  dy?: number;
  steam: boolean;
  evening: boolean;
  /** 0..1, how deep into the night (lib/daylight.ts) */
  night?: number;
  kick: Kick;
  resolution: number;
};

/** m from the wall to the panel's face: just behind the glass, which sits on it (CON-71) */
const PANEL_FRONT = glassDepth(true) - 0.0015;
/** the second line of a double frame (CON-84): a thinner moulding, a little lower than the first */
const LINE_WIDTH = 0.008, LINE_DEPTH = FRAME_DEPTH * 0.7;
/** m: a mitre joint's line on the frame's face (CON-27): a hairline, seen from the close-up */
const MITRE_LINE = 0.0006;
/** m: the frame's bevel; its face is this far in front of the extrusion's depth */
const FRAME_BEVEL = 0.003;
/** m: the silvering seen at a bevelled mirror's very edge, where the chamfer cuts through to the back (CON-27) */
const SILVER_EDGE = 0.0012;

/** one flat quad per joint, merged: a hairline from the inside corner to the outside one, at z */
function mitreLines(joints: [Pt, Pt][], z: number) {
  const pos: number[] = [];
  for (const [[x0, y0], [x1, y1]] of joints) {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const vx = (-(y1 - y0) / l) * (MITRE_LINE / 2), vy = ((x1 - x0) / l) * (MITRE_LINE / 2);
    const a = [x0 - vx, y0 - vy, z], b = [x0 + vx, y0 + vy, z], c = [x1 + vx, y1 + vy, z], d = [x1 - vx, y1 - vy, z];
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** an open frame's spacer (CON-84): a small bar from the glass's edge to the frame, m */
const SPACER = 0.012;

export function MirrorModel({ spec, x, dy = 0, steam, evening, night = 0, kick, resolution }: Props) {
  const h = spec.height / 100;
  const pivot = useRef<THREE.Group>(null);
  const mist = useRef<THREE.MeshBasicMaterial>(null);
  const swing = useRef(REST);
  const framed = spec.frame !== "none";
  // the view's camera must see the band; checked every frame, as the camera can be swapped
  useFrame(({ camera }) => { if (!camera.layers.isEnabled(IN_GLASS_LAYER)) camera.layers.enable(IN_GLASS_LAYER); });

  const geo = useMemo(() => {
    // finer than the maths needs: the close-up is near enough to see a curve break into facets
    const dims = { shape: spec.shape, width: spec.width, height: spec.height, custom: spec.custom, frame: spec.frame, fo: spec.fo, pm: spec.pm, fill: spec.fill };
    // o is the glass; edge is the outside, the panel when the frame has its own outline (CON-71)
    const o = shapeOutline(dims, SMOOTH);
    const panelled = hasPanel(dims);
    // an open frame (CON-84): no board between, the glass held off the frame by spacers
    const open = isOpen(dims);
    const edge = panelled ? outerOutline(dims, SMOOTH) : o;
    // a double line (CON-84): on the panel just inside the frame, or just outside a frame that hugs the glass
    // a moulding's outside cannot follow a wave tighter than the moulding is wide: it sweeps
    // through it, on an outline smoothed just enough (CON-158); its inside still hugs the glass
    const fw = FRAME_WIDTH[spec.thickness];
    const moulding = fair(edge, [0, fw + DOUBLE_GAP + LINE_WIDTH]);
    const lineAt = panelled ? offset(edge, -DOUBLE_GAP - LINE_WIDTH) : offset(moulding, fw + DOUBLE_GAP);
    const line = toShape(offset(lineAt, LINE_WIDTH));
    line.holes.push(new THREE.Path(v2(lineAt)));
    const frameOut = offset(moulding, fw);
    const ring = toShape(frameOut);
    ring.holes.push(new THREE.Path(v2(offset(edge, -0.002))));
    // the panel between frame and glass: a board of the frame's finish, the glass's shape cut out
    const board = toShape(edge);
    board.holes.push(new THREE.Path(v2(o)));
    const extrude = { bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 };
    const visible = framed ? offset(o, -PANE_INSET) : o;
    // the silvering at a bevelled edge: a thin ring where the chamfer meets the frame
    const silverRing = toShape(visible);
    silverRing.holes.push(new THREE.Path(v2(offset(visible, -SILVER_EDGE))));
    // a wood frame of straight lengths shows its joints (CON-27); brass, black and curved frames do not
    const wood = spec.frame === "oak" || spec.frame === "walnut";
    const joints = wood && !open && isMitred(dims) ? mitres(offset(edge, -0.002), frameOut) : [];
    const strip = bevelStrip(visible);
    const chamfer = new THREE.BufferGeometry();
    chamfer.setAttribute("position", new THREE.BufferAttribute(strip.positions, 3));
    chamfer.setIndex(strip.index);
    chamfer.computeVertexNormals();
    const front = fair(o, [...FRONT_GLOW, ...FRONT_STRIP].map(([d]) => d));
    const g = glowBand(edge);
    const halo = new THREE.BufferGeometry();
    halo.setAttribute("position", new THREE.BufferAttribute(g.positions, 3));
    halo.setAttribute("color", new THREE.BufferAttribute(lightColors(g.strength), 4));
    halo.setIndex(g.index);
    // what it hangs on (CON-217): a rail across the back, on a pin in the wall; none on a floor mirror
    const hang = hanger(spec.mount, open ? o : edge);
    // the stand-off's shadow gap on the wall round a hung mirror: a band that multiplies the wall
    let gap: THREE.BufferGeometry | null = null;
    if (hang) {
      // from the mirror's true outside: past the frame's moulding when it has one
      const sb = glowBand(framed ? frameOut : o, 6, SHADOW_REACH);
      gap = new THREE.BufferGeometry();
      gap.setAttribute("position", new THREE.BufferAttribute(sb.positions, 3));
      gap.setAttribute("color", new THREE.BufferAttribute(Float32Array.from(Array.from(sb.strength).flatMap((k) => { const c = standoffShade(k); return [c, c, c]; })), 3));
      gap.setIndex(sb.index);
    }
    return {
      gap,
      hang,
      rail: hang ? new THREE.BoxGeometry(hang.width, RAIL_HEIGHT, RAIL_DEPTH).translate(0, hang.top - RAIL_HEIGHT / 2, -RAIL_DEPTH / 2) : null,
      // the backing board: the whole outside, so nothing behind the mirror shows through
      back: new THREE.ShapeGeometry(toShape(open ? o : edge)),
      panel: panelled && !open ? new THREE.ExtrudeGeometry(board, { bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, depth: PANEL_FRONT - 0.003, UVGenerator: mouldingUV(edge) }) : null,
      // the visible pane: in a frame it stops just inside the opening, so the
      // frame's inner wall never cuts through it (that showed as a dotted line)
      pane: new THREE.ShapeGeometry(toShape(visible)),
      // with a bevel, the flat face stops where the chamfer starts
      face: new THREE.ShapeGeometry(toShape(strip.inner)),
      chamfer,
      silver: spec.bevel ? new THREE.ShapeGeometry(silverRing) : null,
      mitre: joints.length ? mitreLines(joints, FRAME_DEPTH + FRAME_BEVEL + 0.0002) : null,
      frame: new THREE.ExtrudeGeometry(ring, { ...extrude, depth: FRAME_DEPTH, UVGenerator: mouldingUV(edge) }),
      line: spec.double && framed ? new THREE.ExtrudeGeometry(line, { bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, depth: LINE_DEPTH, UVGenerator: mouldingUV(lineAt) }) : null,
      // a bar per spacer, from the glass to the frame, behind the glass's face
      spacers: open ? spacerPoints(dims, SMOOTH).map(([a, b]) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const bar = new THREE.BoxGeometry(len + FRAME_WIDTH[spec.thickness] / 2, SPACER, PANEL_FRONT - 0.004);
        bar.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]));
        bar.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (PANEL_FRONT - 0.004) / 2);
        return bar;
      }) : [],
      // a frameless mirror still has a body: the glass on its backing
      slab: new THREE.ExtrudeGeometry(toShape(o), { ...extrude, bevelSize: 0.0015, bevelThickness: 0.0015, depth: 0.012 }),
      // the strip and its glow on one outline, smoothed only where a wave is tighter than the strip is deep
      ledGlow: band(front, FRONT_GLOW),
      ledStrip: band(front, FRONT_STRIP),
      // metres of LED: the light the band throws into the room grows with it
      ledLength: perimeter(o),
      halo,
    };
  }, [spec.shape, spec.width, spec.height, spec.custom, spec.thickness, spec.frame, spec.fo, spec.pm, spec.fill, spec.double, spec.mount, spec.bevel, framed]);

  useEffect(() => () => {
    for (const g of Object.values(geo)) if (g instanceof THREE.BufferGeometry) g.dispose();
    for (const g of geo.spacers) g.dispose();
  }, [geo]);

  // a floor mirror rests against the wall: it does not swing
  useEffect(() => { if (spec.mount === "floor") swing.current = REST; }, [spec.mount]);
  const invalidate = useThree((s) => s.invalidate);
  // a swing that starts after the view stood still: its first frame must not carry the pause
  const fresh = useRef(false);
  useEffect(() => { if (kick.id > 0) { if (swing.current === REST) fresh.current = true; swing.current = nudge(swing.current, kick.push); invalidate(); } }, [kick, invalidate]);

  const misty = steam && !spec.antifog;
  // the steam fades in or out over frames: start them
  useEffect(() => { invalidate(); }, [misty, invalidate]);
  const real = useReal(finishOf(spec.frame as FrameId));

  useFrame((state, dt) => {
    const t = Math.min(dt, 0.05);
    if (spec.mount === "wall") swing.current = step(swing.current, pendulumLength(h), swingDt(dt, fresh.current));
    fresh.current = false;
    // settled: let the view stop drawing; any swing still visible asks for the next frame
    const s0 = swing.current;
    if (Math.abs(s0.angle) < 1e-5 && Math.abs(s0.velocity) < 1e-5) swing.current = REST;
    else state.invalidate();
    if (pivot.current) pivot.current.rotation.z = swing.current.angle;
    if (mist.current) {
      // steam builds slowly and clears fast
      const target = misty ? 0.72 : 0;
      mist.current.opacity += (target - mist.current.opacity) * Math.min(1, t * (misty ? 1.2 : 4));
      mist.current.visible = mist.current.opacity > 0.005;
      if (Math.abs(target - mist.current.opacity) > 0.002) state.invalidate();
    }
  });

  const { base, z, lean } = placement(spec);
  // a hung mirror swings on its pin; a floor mirror's pivot stays at its top, where it never moves
  const pivotY = geo.hang ? h / 2 + geo.hang.hook : h;
  // raised glass (CON-84) stands proud of its panel
  const glassZ = glassDepth(framed) + (spec.raised && framed ? RAISE : 0);
  const tone = TONE[spec.tone];
  const led = ledLevels(evening, night);
  const added = useAddedLight();

  return (
    <group position={[x, base + dy, z]} rotation={[lean, 0, 0]}>
      {/* the steel pin in the wall, fixed: the rail rests on it, and it shows when the mirror swings */}
      {geo.hang && (
        <mesh position={[0, pivotY, -(z + RAIL_DEPTH) / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.003, 0.003, z - RAIL_DEPTH, 8]} />
          <meshStandardMaterial color="#9a9893" metalness={1} roughness={0.35} />
        </mesh>
      )}
      <group ref={pivot} position={[0, pivotY, 0]}>
        <group position={[0, h / 2 - pivotY, 0]}>
          {/* just off the wall's face, under every other layer; it moves with the mirror when it swings */}
          {geo.gap && (
            <mesh geometry={geo.gap} position={[0, -SHADOW_DROP, -z + 0.004]} renderOrder={10}>
              <meshBasicMaterial vertexColors transparent premultipliedAlpha blending={THREE.MultiplyBlending} depthWrite={false} toneMapped={false} />
            </mesh>
          )}
          {geo.rail && (
            <mesh geometry={geo.rail}>
              <meshStandardMaterial color="#3b2e25" roughness={0.85} />
            </mesh>
          )}
          {/* the light strip behind the glass washes the wall around the mirror, following its shape */}
          {spec.led === "back" && (
            <mesh geometry={geo.halo} position={[0, 0, -0.012]} renderOrder={-1}>
              <meshBasicMaterial key={added.key}
                color={hot(tone, led.halo)} vertexColors transparent {...added.props}
                depthWrite={false} toneMapped={false}
              />
            </mesh>
          )}

          {/* the backing board: nothing behind the mirror shows through it */}
          <mesh geometry={geo.back} position={[0, 0, 0.001]}>
            <meshBasicMaterial color="#2a2622" />
          </mesh>

          {geo.panel && (
            <mesh geometry={geo.panel} castShadow receiveShadow>
              <meshStandardMaterial key={`panel-${spec.frame}-${!!real}`} {...frameMaterial(spec.frame as FrameId, real)} />
            </mesh>
          )}

          {geo.spacers.map((g, i) => (
            <mesh key={i} geometry={g} castShadow>
              <meshStandardMaterial key={`spacer-${spec.frame}-${!!real}`} {...frameMaterial(spec.frame as FrameId, real)} />
            </mesh>
          ))}

          {/* raised glass sits on a riser of its own shape: its green edge shows above the panel */}
          {spec.raised && framed && (
            <mesh geometry={geo.slab} position={[0, 0, glassZ - RAISE - 0.0015]} castShadow>
              <meshStandardMaterial color="#9ec2b4" metalness={0.3} roughness={0.12} envMap={real?.studio ?? null} />
            </mesh>
          )}

          {geo.line && (
            <mesh geometry={geo.line} castShadow>
              <meshStandardMaterial key={`line-${spec.frame}-${!!real}`} {...frameMaterial(spec.frame as FrameId, real)} />
            </mesh>
          )}

          {/* where the lengths of a wood moulding meet: a fine dark joint across the frame's face */}
          {geo.mitre && (
            <mesh geometry={geo.mitre} renderOrder={1}>
              <meshBasicMaterial color="#1b130d" transparent opacity={0.45} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
            </mesh>
          )}

          {framed ? (
            <mesh geometry={geo.frame} castShadow>
              {/* keyed so the material is rebuilt when maps arrive or go: three compiles a shader per map set */}
              <meshStandardMaterial key={`${spec.frame}-${!!real}`} {...frameMaterial(spec.frame as FrameId, real)} />
            </mesh>
          ) : (
            <mesh geometry={geo.slab} castShadow>
              {/* the edge of float glass is green: you see it most on a frameless mirror */}
              <meshStandardMaterial color="#9ec2b4" metalness={0.3} roughness={0.12} envMap={real?.studio ?? null} />
            </mesh>
          )}

          <mesh geometry={spec.bevel ? geo.face : geo.pane} position={[0, 0, glassZ]}>
            <MirrorGlass resolution={resolution} color={TINT[spec.glass]} />
          </mesh>

          {/* the chamfer: the glass drops towards its edge and catches the light at an angle */}
          {spec.bevel && (
            <mesh geometry={geo.chamfer} position={[0, 0, glassZ]}>
              <meshStandardMaterial color={TINT[spec.glass]} metalness={1} roughness={0.06} envMapIntensity={1.6} />
            </mesh>
          )}

          {/* the silvering, seen where the chamfer cuts through the glass to its back */}
          {geo.silver && (
            <mesh geometry={geo.silver} position={[0, 0, glassZ - BEVEL_DROP + 0.0003]}>
              <meshStandardMaterial color="#9aa0a3" metalness={1} roughness={0.35} envMap={real?.studio ?? null} />
            </mesh>
          )}

          {spec.led === "front" && (
            <group position={[0, 0, glassZ + 0.001]}>
              <mesh geometry={geo.ledGlow} ref={inGlass}>
                <meshBasicMaterial key={added.key} color={hot(tone, 1.2)} vertexColors transparent opacity={led.stripGlow} {...added.props} depthWrite={false} toneMapped={false} />
              </mesh>
              <mesh geometry={geo.ledStrip} ref={inGlass}>
                <meshBasicMaterial color={hot(tone, led.strip)} vertexColors toneMapped={false} />
              </mesh>
              {/* a front-lit mirror is a lamp: at night it lights the basin, the counter and the
                  wall around it, and the glass shows that lit room back (CON-129) */}
              {led.room > 0 && (
                <pointLight position={[0, 0, FRONT_THROW]} color={tone} intensity={led.room * geo.ledLength * ROOM_LIGHT} distance={0} decay={2} />
              )}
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

