"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, type ComponentType, type ReactNode, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { posed } from "@/lib/scenePose";
import { type V3, closeup, lensFov } from "@/lib/closeup";
import { ORBIT, STAND_MAX, keepInside, openingPose, sideClear, widen } from "@/lib/camera";
import { daylight } from "@/lib/daylight";
import { gradeAt } from "@/lib/grade";
import { eyeShot, standDistance, standings } from "@/lib/visibility";
import { WOOD_FACE, type WoodOnWall, woodUnder } from "@/lib/placement";
import { type MirrorSpec, floorStand, placement, spots } from "@/lib/mirror";
import { type FlatReason } from "@/lib/analytics/studioPerf";
import { drawnReflections } from "./MirrorGlass";
import { fieldStats } from "./fieldStats";
import { EXPORT_QUALITY, QUALITY, type Quality, START_TIER, reflectorSize } from "@/lib/quality";
import { type Network, REFINE_AFTER_MS, roomSetUrl, setSteps } from "@/lib/roomSet";
import { readDevice, startTier } from "@/lib/deviceTier";
import { FrameRate } from "@/lib/frameRate";
import { type RoomId, roomBox, wallHex } from "@/lib/rooms";
import { doorShut, inDoor, onDoor } from "@/lib/door";
import { type Aim, CameraRig, ComeIn, ViewMove } from "./CameraRig";
import type { Capture } from "./exportImage";
import type { PostProps } from "./Post";
import type { Look } from "./postLook";
import { PAINTED_SHADOW } from "./lightPhoto";
import { OnWood, Straight } from "./addedLight";
import { applyFrame } from "./frameView";
import { type Hand, HeldOutline, Steer, TapAway, useTap, useWallDrag } from "./hand";
import { type Kick, MirrorModel } from "./MirrorModel";
import { Box, Room, RoomSize, moodOf, useRoomSize } from "./rooms";
import { LightCtx, SignsOff } from "./roomLight";
import { Facade, facadeSky } from "./facade";
import { type At, PieceModel } from "./PieceModel";
import { type Box as WallBox, type Guide, pieceSize } from "@/lib/placement";
import type { PieceSpec } from "@/lib/shop/pieces";
import { type DesignItem, itemBox } from "@/lib/design/document";
import { finishColour } from "@/lib/boiserie";
import { type WoodSpec, madeOf } from "@/lib/shop/pieces";
import { reachOf } from "./Joinery";
import { Person } from "./Person";
import { breath, warmScene } from "./warm";

/** what the view shows besides the piece; `hour` is the time of day, 7 to 23 (lib/daylight.ts) */
/**
 * what the view shows, never part of the order: off is the neon signs switched off (CON-263);
 * facade shows a sign for outdoor use on an outside wall instead of the room (CON-267)
 */
export type View = { steam: boolean; hour: number; figure: boolean; dims: boolean; off: boolean; facade: boolean };
/** a move asked for by the hand, in cm; `done` once it lets go (one step for undo) */
export type Place = (x: number, y: number, done?: boolean) => void;
/** The people in front of the mirror: their heights in cm, who stands in front, and whether we look through their eyes. */
export type People = { heights: number[]; active: number; eye: boolean };
type Eye = { x: number; z: number; height: number };
const ONE_ADULT: People = { heights: [170], active: 0, eye: false };

/**
 * What hangs at `box`, brought out to the face of the wood wall under it (CON-300, CON-305), where
 * its light knows what it lands on (addedLight.ts).
 */
function Hung({ box, woods, children }: { box: WallBox | null; woods: WoodOnWall[]; children: ReactNode }) {
  const wood = box && woodUnder(box, woods);
  return <OnWood.Provider value={wood}><group position={[0, 0, wood ? WOOD_FACE[wood.style] : 0]}>{children}</group></OnWood.Provider>;
}

const hexOf = (p: WoodSpec) => { const w = madeOf(p); return w ? finishColour(w.wood) : undefined; };

/** The mirrors, and the hand on them: a tap picks them up (and swings them), a drag then moves them. */
function MirrorRow({ spec, view, onPlace, resolution, woods, hand }: { spec: MirrorSpec; view: View; onPlace: Place; resolution: number; woods: WoodOnWall[]; hand: Hand }) {
  const [kick, setKick] = useState<Kick>({ id: 0, push: 0 });
  const at = spots(spec);
  const swing = (push: number) => setKick((k) => ({ id: k.id + 1, push }));
  // let go after a slide and it keeps a little of the movement; a tap pushes the side you touched
  const drag = useWallDrag(hand.moving, () => ({ x: spec.x, y: spec.y }), onPlace, (dir) => swing(dir * 0.22));
  const tap = useTap("held", hand, (x) => swing((x >= spec.x / 100 ? -1 : 1) * 0.3));

  return (
    <group {...tap} {...drag}>
      {at.map((p, i) => (
        <Hung key={i} box={mirrorBox(spec, p)} woods={woods}>
          <MirrorModel spec={spec} x={p.x / 100} dy={p.dy / 100} steam={view.steam} evening={daylight(view.hour).evening} night={daylight(view.hour).night} kick={kick} resolution={resolution} />
        </Hung>
      ))}
    </group>
  );
}

/** A piece other than a mirror, and the hand on it. */
function PieceOnWall({ p, image, at, rot = 0, onPlace, hand }: { p: PieceSpec; image?: string; at: At | null; rot?: number; onPlace: Place; hand: Hand }) {
  const drag = useWallDrag(hand.moving, () => at ?? { x: 0, y: 0 }, onPlace);
  const tap = useTap("held", hand);
  // wallpaper covers the wall: nothing to move, but its menu opens
  if (!at) return <group {...tap}><PieceModel p={p} image={image} at={null} /></group>;
  // the tilt turns the piece round its own middle, clockwise for a positive angle
  const size = pieceSize(p);
  const cx = at.x / 100, cy = (at.y + (size?.h ?? 0) / 2) / 100;
  return (
    <group {...tap} {...drag}>
      <group position={[cx, cy, 0]} rotation-z={(-rot * Math.PI) / 180}>
        <group position={[-cx, -cy, 0]}><PieceModel p={p} image={image} at={at} /></group>
      </group>
    </group>
  );
}

/** another piece on the wall (CON-32), as the studio state hands it to the view */
export type OtherView = { item: DesignItem; index: number; mirror: MirrorSpec | null; image?: string };
const STILL: Kick = { id: 0, push: 0 };

/**
 * A piece on the wall that is not in hand: drawn as it is. A tap (not a drag, which turns the
 * room: useTap tells them apart) puts it in hand.
 */
function OtherOnWall({ o, view, resolution, woods, hand }: { o: OtherView; view: View; resolution: number; woods: WoodOnWall[]; hand: Hand }) {
  const tap = useTap(o.index, hand);
  if (o.mirror) {
    const m = o.mirror, d = daylight(view.hour);
    return (
      <group {...tap}>
        {spots(m).map((p, i) => (
          <Hung key={i} box={mirrorBox(m, p)} woods={woods}>
            <MirrorModel spec={m} x={p.x / 100} dy={p.dy / 100} steam={view.steam} evening={d.evening} night={d.night} kick={STILL} resolution={resolution} />
          </Hung>
        ))}
      </group>
    );
  }
  const p = o.item.piece as PieceSpec, at = o.item.at;
  if (!at) return <group {...tap}><PieceModel p={p} image={o.image} at={null} /></group>;
  const size = pieceSize(p);
  const cx = at.x / 100, cy = (at.y + (size?.h ?? 0) / 2) / 100;
  return (
    <group {...tap}>
      <Hung box={itemBox(o.item)} woods={p.kind === "neon" ? woods : []}>
        <group position={[cx, cy, 0]} rotation-z={(-o.item.rot * Math.PI) / 180}>
          <group position={[-cx, -cy, 0]}><PieceModel p={p} image={o.image} at={at} /></group>
        </group>
      </Hung>
    </group>
  );
}

/**
 * The camera never leaves the room, whatever its size: after the orbit and the camera moves, it is
 * kept inside the walls. Then the lens is set for how far it stands (CON-302). Both come after the
 * orbit (-1) and before the mirrors draw their reflection (0), which is made with this same lens.
 */
function KeepInside({ room }: { room: RoomId }) {
  const { W, H } = useRoomSize();
  useFrame(({ camera, controls, size }) => {
    const p = camera.position;
    const target = (controls as { target?: THREE.Vector3 } | null)?.target;
    if (!target) return;
    // a close-up or a flight goes where it was sent: the walls only
    const [x, y, z] = keepInside(p.toArray(), target.toArray(), { ww: W * 100, wh: H * 100 }, camera.userData.held ? undefined : sideClear(room));
    if (Math.abs(x - p.x) + Math.abs(y - p.y) + Math.abs(z - p.z) > 1e-6) {
      p.set(x, y, z);
      // moved round: it still looks at the same place
      camera.lookAt(target);
    }
    applyFrame(camera, size.width, size.height, undefined, widen(p.distanceTo(target)));
  }, -0.5);
  return null;
}

/**
 * Before the first frame: the card builds the programs of everything in the room at once (warm.ts),
 * while the page stays free. The view draws nothing until then (the canvas's frameloop); the flat
 * picture is still on screen.
 */
function Ready({ straight, onReady }: { straight: boolean; onReady: () => void }) {
  const get = useThree((s) => s.get);
  const how = useRef({ straight, onReady });
  useEffect(() => { how.current = { straight, onReady }; });
  useEffect(() => {
    let live = true;
    const { gl, scene, camera } = get(), done = () => { if (live) how.current.onReady(); };
    warmScene(gl, scene as THREE.Scene, camera, how.current.straight, () => live).then(done, done);
    return () => { live = false; };
  }, [get]);
  return null;
}

/**
 * What joins the scene `after` so many turns of the page: the room, the pieces and the lights in the
 * reflections are each built in a turn of their own, not in one long freeze. Nothing is drawn before
 * they are all there (Ready comes last), so nobody sees them arrive one by one.
 */
function Later({ after, children }: { after: number; children: ReactNode }) {
  const [here, setHere] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => { for (let n = 0; n < after && live; n++) await breath(); if (live) setHere(true); })();
    return () => { live = false; };
  }, [after]);
  return here ? children : null;
}

/** the view starts to draw: asks for the first frame */
function Wake({ on }: { on: boolean }) {
  const invalidate = useThree((s) => s.invalidate), loop = useThree((s) => s.frameloop);
  useEffect(() => { if (on && loop === "demand") invalidate(); }, [on, loop, invalidate]);
  return null;
}

/** The lines a moving piece has snapped to: thin brass lines across the wall, one mesh each. */
function Guides({ lines }: { lines: Guide[] }) {
  const { W: w, H: h } = useRoomSize();
  return (
    <group position={[0, 0, 0.014]}>
      {lines.map((g) => (
        <mesh key={g.label} position={g.axis === "x" ? [g.at / 100, h / 2, 0] : [0, g.at / 100, 0]} raycast={() => null}>
          <planeGeometry args={g.axis === "x" ? [0.005, h] : [w, 0.005]} />
          <meshBasicMaterial color="#9a7444" transparent opacity={0.85} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function blankTag() {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 128;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function writeTag(t: THREE.CanvasTexture<HTMLCanvasElement>, text: string, soft: boolean) {
  const g = t.image.getContext("2d")!;
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = "#fafaf7"; g.strokeStyle = "#7a5c33"; g.lineWidth = 5;
  g.setLineDash(soft ? [14, 10] : []);
  g.beginPath(); g.roundRect(6, 6, 500, 116, 58); g.fill(); g.stroke();
  g.fillStyle = "#2b2420"; g.font = "700 64px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, 256, 68);
  t.needsUpdate = true;
}

/** A small paper tag on the wall, always readable. */
function Label({ at, text, soft = false }: { at: [number, number, number]; text: string; soft?: boolean }) {
  // one canvas and one texture per tag, written over when its words change: a slider changes them many times a second
  const map = useMemo(() => blankTag(), []);
  const invalidate = useThree((s) => s.invalidate), written = useRef(false);
  useLayoutEffect(() => {
    if (written.current) { writeTag(map, text, soft); return; }
    // the first writing sets the letters up, which takes a while: not in the same breath as the whole room
    const t = setTimeout(() => { written.current = true; writeTag(map, text, soft); invalidate(); }, 0);
    return () => clearTimeout(t);
  }, [map, text, soft, invalidate]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    // drawn over the furniture, like a note on a plan: a console under the mirror must not hide its width
    <mesh position={at} renderOrder={10}>
      <planeGeometry args={[0.44, 0.11]} />
      {/* always on top, and its depth is written: the contact shading would else draw what lies under it, a wood wall's slats, across the text */}
      <meshBasicMaterial map={map} transparent toneMapped={false} depthFunc={THREE.AlwaysDepth} alphaTest={0.5} />
    </mesh>
  );
}

// Only the measuring overlay needs to react to the door. Subscribing the
// whole scene would make React reconcile the room during the return.
function Dimensions(props: { b: WallBox; onWall: boolean; lift?: number }) {
  const hidden = useSyncExternalStore(onDoor, doorShut);
  return hidden ? null : <DimensionLines {...props} />;
}

/** Width, height and distance from the floor, drawn on the wall like on a plan, or `lift` m in front of it, on a wood wall. */
function DimensionLines({ b, onWall, lift = 0 }: { b: WallBox; onWall: boolean; lift?: number }) {
  const { W, H } = useRoomSize();
  const w = b.w / 100, h = b.h / 100, base = b.y / 100, x = b.x / 100;
  // the height is marked left of the piece, else right of it; on a wall too narrow for
  // either, the line hugs the piece's edge and its label goes above the piece
  const fitsLeft = x - w / 2 - 0.62 >= -W / 2, fitsRight = x + w / 2 + 0.62 <= W / 2;
  const side = fitsLeft ? "left" : fitsRight ? "right" : "above";
  const left = side === "left" ? x - w / 2 - 0.12 : side === "right" ? x + w / 2 + 0.12 : Math.max(-W / 2 + 0.03, x - w / 2 - 0.05);
  const tag = side === "left" ? left - 0.26 : side === "right" ? left + 0.26 : x;
  const tagY = side === "above" ? Math.min(base + h + 0.1, H - 0.08) : base + h / 2;
  const under = base - 0.1;
  // the measuring lines, as one mesh: one draw call instead of six (CON-114)
  const lines = useMemo(() => {
    const bars: [V3, V3][] = [
      [[left, base + h / 2, 0], [0.006, h, 0.002]], [[left, base, 0], [0.06, 0.006, 0.002]], [[left, base + h, 0], [0.06, 0.006, 0.002]],
    ];
    if (onWall) bars.push([[x, under, 0], [w, 0.006, 0.002]], [[x - w / 2, under, 0], [0.006, 0.06, 0.002]], [[x + w / 2, under, 0], [0.006, 0.06, 0.002]]);
    const parts = bars.map(([at, size]) => new THREE.BoxGeometry(...size).translate(...at));
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return merged;
  }, [left, base, h, onWall, x, under, w]);
  useEffect(() => () => lines.dispose(), [lines]);
  return (
    <group position={[0, 0, 0.012 + lift]}>
      <mesh geometry={lines} castShadow receiveShadow>
        <meshStandardMaterial color="#7a5c33" roughness={0.85} />
      </mesh>
      <Label at={[tag, tagY, 0.001]} text={`${side === "above" ? "h " : ""}${Math.round(b.h)} cm`} />
      {onWall && (
        <>
          <Label at={[x, under - 0.08, 0.001]} text={`${Math.round(b.w)} cm`} />
          <Label at={[side === "above" ? x : tag, base / 2, 0.03]} text={`↕ ${Math.round(b.y)} cm`} soft />
        </>
      )}
    </group>
  );
}

/** One mirror of a set (the first, unless told which), as a box on the wall, in cm. */
function mirrorBox(spec: MirrorSpec, at = spots(spec)[0]): WallBox {
  return { x: at.x, y: placement(spec).base * 100 + at.dy, w: spec.width, h: spec.height };
}

/** A glazed vase on a stand, placed where the close-up's glass reflects it: clear, bronze and smoked show against the same thing. */
function Vase({ at }: { at: V3 }) {
  const body = useMemo(() => {
    const pts = [[0, 0], [0.05, 0], [0.075, 0.05], [0.08, 0.12], [0.06, 0.2], [0.035, 0.25], [0.04, 0.28], [0.043, 0.285]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(pts, 40);
  }, []);
  useEffect(() => () => body.dispose(), [body]);
  const [x, y, z] = at;
  const foot = Math.max(0.05, y - 0.14);
  return (
    <group position={[x, 0, z]}>
      <Box at={[0, foot / 2, 0]} size={[0.24, foot, 0.24]} color="#e9e2d6" />
      <mesh geometry={body} position={[0, foot, 0]} castShadow>
        <meshStandardMaterial color="#2f6f73" roughness={0.25} />
      </mesh>
      <mesh position={[0, foot + 0.4, 0]} rotation={[0, 0, 0.12]}>
        <cylinderGeometry args={[0.004, 0.006, 0.36, 6]} />
        <meshStandardMaterial color="#6b5a3c" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Where the camera is held: the finish close-up (with the vase it brings into the reflection), or a person's own eyes. */
function Shots({ spec, close, eye, lift }: { spec: MirrorSpec; close: boolean; eye: Eye | null; lift: number }) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const { shape, width, height, x, qty, mount, y, frame, arr, gap, ww, wh, custom } = spec;
  const near = useMemo(
    () => {
      const s = closeup({ shape, width, height, x, qty, mount, y, frame, arr, gap, ww, wh, custom }, aspect);
      // on a wood wall the mirror stands out from the wall, and the whole shot with it
      const out = ([a, b, c]: V3): V3 => [a, b, c + lift];
      return { ...s, position: out(s.position), target: out(s.target), vase: out(s.vase) };
    },
    [lift, shape, width, height, x, qty, mount, y, frame, arr, gap, ww, wh, custom, aspect],
  );
  const ex = eye?.x, ez = eye?.z, eh = eye?.height;
  const eyes = useMemo(
    () => (ex === undefined || ez === undefined || eh === undefined ? null : eyeShot({ shape, width, height, x, qty, mount, y, frame, ww, custom }, eh, { x: ex, z: ez })),
    [shape, width, height, x, qty, mount, y, frame, ww, custom, ex, ez, eh],
  );
  const on = close || !!eyes;
  return (
    <>
      <CameraRig on={on} shot={!close && eyes ? eyes : near} />
      {close && <Vase at={near.vase} />}
    </>
  );
}

/** Hands the page a way to make the downloadable image, once the scene is there. */
function Exporter({ onReady, setHigh, look }: { onReady: (c: Capture | null) => void; setHigh: (on: boolean) => void; look: Look }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    // the export code (and its effect chain) comes when a picture is asked for, not with the view
    onReady(({ strip }) => import("./exportImage").then((m) => m.capture(get, setHigh, strip, look)));
    return () => onReady(null);
  }, [get, onReady, setHigh, look]);
  return null;
}

/**
 * Names the picture for screen readers, once it is really drawing. Set on the canvas itself (not its
 * wrapper), so that without WebGL the fallback message inside the canvas is still read as text.
 */
function Described({ label }: { label: string }) {
  const el = useThree((s) => s.gl.domElement);
  useEffect(() => {
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", label);
  }, [el, label]);
  return null;
}
/**
 * What the last frame cost (renderer.info), the step it ran on and where the camera stands, for the
 * browser tests (budget.mjs holds every room to its tier's budget, lib/quality.ts). Read-only, nothing else uses it.
 */
function Budget({ tier }: { tier: number }) {
  const get = useThree((s) => s.get);
  // count every pass of a frame (shadows, reflection, glow), not only the last one: reset once, before all of them
  useEffect(() => {
    const { info } = get().gl;
    info.autoReset = false;
    return () => { info.autoReset = true; };
  }, [get]);
  useFrame(({ gl }) => gl.info.reset(), -1000);
  useEffect(() => {
    const w = window as unknown as { __studioCost?: () => object };
    w.__studioCost = () => {
      const { gl, camera } = get(), { render, memory } = gl.info;
      return { tier, calls: render.calls, triangles: render.triangles, textures: memory.textures, geometries: memory.geometries, reflections: drawnReflections.n, fov: (camera as THREE.PerspectiveCamera).fov, camera: camera.position.toArray() };
    };
    return () => { delete w.__studioCost; };
  }, [get, tier]);
  return null;
}

/** Moves the quality step with the frame rate (lib/frameRate.ts). Paused while the image to download is made. */
function StepMonitor({ tier, paused, onStep }: { tier: number; paused: boolean; onStep: (tier: number) => void }) {
  const rate = useRef<FrameRate | null>(null);
  useFrame(() => {
    if (paused || doorShut()) return;
    const next = (rate.current ??= new FrameRate(QUALITY.length - 1)).frame(performance.now(), tier);
    if (next !== tier) onStep(next);
  });
  return null;
}

/**
 * The sun's shadow map is redrawn only when the room changes, never because the camera moved: it
 * looks the same from every angle, and redrawing it costs one draw call per shadow-casting mesh on
 * every frame of an orbit (CON-114). Checked just before each picture is drawn (scene.onBeforeRender,
 * which three calls before the shadow pass), so the last frame of a move, a swing or a set fading in
 * already has its shadow. Once the sun is down the map stops updating, as before.
 * The light keeps `shadow.autoUpdate` off; a light rebuilt for a new map size counts as a change.
 */
function SunShadow({ sun, up }: { sun: RefObject<THREE.DirectionalLight | null>; up: boolean }) {
  const get = useThree((s) => s.get);
  const isUp = useRef(up);
  // set at commit, before the frame the change asks for is drawn
  useLayoutEffect(() => { isUp.current = up; }, [up]);
  // a new frame has begun: the room is looked at once in it (set before every other frame callback)
  const fresh = useRef(false);
  useFrame(() => { fresh.current = true; }, -1001);
  useEffect(() => {
    const { scene } = get();
    const seen = { pose: [] as number[], up: false };
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) {
      before.apply(this, args);
      const light = sun.current;
      // Only the frame's first pass that can draw shadows is looked at. The others change the room
      // for themselves and put it back: the mirror's reflection hides its own glass (it turns
      // shadows off for that pass), the ambient occlusion's transparency passes hide every opaque
      // mesh. Read there, those changes would redraw the shadow on every frame.
      if (!light || !fresh.current || !get().gl.shadowMap.autoUpdate) return;
      fresh.current = false;
      const moved = posed(scene, seen.pose);
      if (isUp.current && (moved || !seen.up)) light.shadow.needsUpdate = true;
      seen.up = isUp.current;
    };
    return () => { scene.onBeforeRender = before; };
  }, [get, sun]);
  return null;
}

/**
 * Field numbers (CON-9, ./fieldStats.ts): the first frame, then the gap between frames while
 * the view is drawn. Frames drawn at export quality (the downloadable picture) are left out.
 */
function FieldProbe({ high }: { high: boolean }) {
  useFrame((_, delta) => { if (!high) fieldStats.frame(delta * 1000); });
  return null;
}

/**
 * For the browser tests (scripts/e2e/browser.mjs `still`): when the view last drew a frame, and
 * whether the furniture set has faded in. The view only draws when something changes, so a long
 * gap since the last frame means the picture is still: a test waits for that instead of sleeping
 * a fixed time, which was slow on a fast machine and too short on a loaded one (CON-108).
 */
type Drawn = { last: number; set: boolean };
function DrawnMark({ set }: { set: boolean }) {
  const mark = () => ((window as unknown as { __studioDrawn?: Drawn }).__studioDrawn ??= { last: 0, set: false });
  useFrame(() => { mark().last = performance.now(); });
  useEffect(() => { mark().set = set; }, [set]);
  return null;
}

/** The flat drawing stands in for the 3D view: counted once, then shown. */
function Flat({ reason, children }: { reason: FlatReason; children: ReactNode }) {
  useEffect(() => { fieldStats.flat(reason); }, [reason]);
  return <>{children}</>;
}

/**
 * When the 3D view cannot start or breaks, the flat drawing takes its place instead of the whole
 * page failing. The usual cause is a device without WebGL (old phones, locked-down machines): an
 * expected limit, so it is only counted. Anything else is a bug, so it also goes to Sentry (when
 * a DSN is set, loaded the same lazy way as instrumentation-client.ts).
 * The Canvas's own `fallback` prop is not enough: it is content inside the <canvas> element,
 * shown only by browsers with no canvas at all, and always mounted otherwise.
 */
class SceneGuard extends Component<{ fallback: ReactNode; children: ReactNode; /** another, lighter try before giving up; null once it was made */ again: (() => void) | null }, { reason: FlatReason | null }> {
  state: { reason: FlatReason | null } = { reason: null };
  static getDerivedStateFromError(e: unknown) {
    return { reason: /webgl/i.test(String((e as Error)?.message ?? e)) ? "no_webgl" : "scene_error" } as const;
  }
  componentDidCatch(e: unknown) {
    this.props.again?.();
    if (this.state.reason === "no_webgl" || !process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    import("@sentry/nextjs").then((Sentry) => Sentry.captureException(e)).catch(() => { /* reporting must not break the page */ });
  }
  render() {
    if (this.state.reason && this.props.again) return null;
    return this.state.reason ? <Flat reason={this.state.reason}>{this.props.fallback}</Flat> : this.props.children;
  }
}

/**
 * The lens follows the view's shape: about a 35 mm lens on a wide screen, wider on a tall
 * phone so the wall still fits across (lib/closeup.ts lensFov). On the phone layout the light,
 * measures and "see them in the room" chips sit over the bottom of the view, where the furniture
 * under the mirror is: the picture moves up above them (frameView.ts, CON-63).
 */
function Lens() {
  const get = useThree((s) => s.get);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const el = useThree((s) => s.gl.domElement);
  const [covered, setCovered] = useState(0);
  useEffect(() => {
    const view = el.closest(".studio-view");
    const bar = view?.querySelector<HTMLElement>(".studio-quick");
    // the same breakpoint as the phone layout in app/galerie.css
    const phone = matchMedia("(max-width: 900px)");
    const measure = () => {
      if (!bar || !phone.matches) return setCovered(0);
      const c = el.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
      setCovered(Math.max(0, Math.round(c)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (bar) ro.observe(bar);
    phone.addEventListener("change", measure);
    return () => { ro.disconnect(); phone.removeEventListener("change", measure); };
  }, [el]);
  useEffect(() => {
    const { camera, invalidate } = get();
    if (applyFrame(camera, width, height, covered)) invalidate();
  }, [get, width, height, covered]);
  return null;
}

/**
 * The finishing effects (Post.tsx) in their own chunk (CON-355): a step that draws them fetches
 * it, the lowest step (most mid-range phones) never does. Kept once here, so a later step up draws
 * them at once.
 */
let PostView: ComponentType<PostProps> | null = null;
let postLoad: Promise<void> | null = null;
const loadPost = () => (postLoad ??= import("./Post").then((m) => { PostView = m.Post; }, (e) => { postLoad = null; throw e; }));

type Props = {
  spec: MirrorSpec; view: View; onPlace: Place; fallback: ReactNode; close: boolean; onCapture: (c: Capture | null) => void;
  piece?: PieceSpec | null; pieceImage?: string; place?: At | null; onPlacePiece?: Place; guides?: Guide[];
  aim?: Aim | null; focus?: WallBox | null; rot?: number;
  /** the label of the button that starts the view again after the graphics context was lost */
  retry?: string;
  /** who stands in front of the mirror */
  people?: People;
  /** what the picture shows, for someone who cannot see it */
  label?: string;
  /** whether the room's furniture set is still on its way: loading, or fading in over the plain room */
  onRefine?: (busy: boolean) => void;
  /** the other pieces on the wall (CON-32), each with its place in the panel's list */
  others?: OtherView[];
  /** whether the piece in hand follows a drag, and what a tap or a right-click asks for (hand.tsx) */
  hand?: Hand;
};

const NO_HAND: Hand = { moving: false, onTap: () => {}, onAway: () => {}, onMenu: () => {} };

export default function Scene({ spec, view, onPlace, fallback, close, onCapture, piece, pieceImage, place = null, onPlacePiece, guides = [], aim = null, focus = null, rot = 0, retry, people = ONE_ADULT, label, onRefine, others = [], hand = NO_HAND }: Props) {
  // the mirrors on the wall, in hand or waiting beside the piece in hand: the room makes way for them
  const mirrors = [...(piece ? [] : [spec]), ...others.flatMap((o) => o.mirror ?? [])];
  // the wood walls: a neon or a mirror over one hangs on its face (CON-300, CON-305)
  const woods: WoodOnWall[] = [
    ...(piece?.kind === "wood" && focus ? [{ box: focus, rot, style: piece.style, wood: piece.wood, hex: hexOf(piece) }] : []),
    ...others.flatMap(({ item }) => { const box = itemBox(item); return item.piece.kind === "wood" && box ? [{ box, rot: item.rot, style: item.piece.style, wood: item.piece.wood, hex: hexOf(item.piece) }] : []; }),
  ];
  // how far the piece in hand stands from the wall: its measures and its close-up go with it
  const held = !piece ? mirrorBox(spec) : piece.kind === "neon" ? focus : null;
  const under = held && woodUnder(held, woods);
  const lift = under ? WOOD_FACE[under.style] : 0;
  const pieceXs = [...(piece && place ? [place.x] : []), ...others.flatMap((o) => (o.mirror || !o.item.at ? [] : [o.item.at.x]))];
  // what stands on the floor against the wall: the room's own furniture makes way for it (CON-457)
  const stands = [...(piece?.kind === "wood" && focus ? [{ p: piece, box: focus }] : []), ...others.flatMap(({ item }) => { const box = itemBox(item); return item.piece.kind === "wood" && box ? [{ p: item.piece, box }] : []; })]
    .flatMap(({ p, box }) => { const w = madeOf(p); return w ? [{ x0: (box.x - box.w / 2) / 100, x1: (box.x + box.w / 2) / 100, z: reachOf(w) / 100 }] : []; });
  const xs = [...mirrors.flatMap((m) => spots(m).map((p) => p.x)), ...pieceXs].map((x) => x / 100);
  const widest = Math.max(0, ...mirrors.map((m) => m.width), ...(piece && focus ? [focus.w] : []), ...others.flatMap((o) => (o.mirror ? [] : [itemBox(o.item)?.w ?? 0])));
  const othersKey = others.map((o) => JSON.stringify([o.item.at, o.mirror && [o.mirror.width, o.mirror.height, o.mirror.qty, o.mirror.mount]])).join("|");
  const mood = moodOf(spec.room);
  // a sign made for outdoor use, seen on a façade: only while it is the piece in hand and still outdoor
  const outside = view.facade && piece?.kind === "neon" && piece.outdoor;
  const day = useMemo(() => daylight(view.hour), [view.hour]);
  // the sun comes in through the window behind the camera; its height in the room is kept
  // gentler than in the sky, so the wall in front never goes to a grazing light at midday
  const light = useMemo(() => ({ day, sunAt: [day.sunDir[0] * 6, 0.6 + day.sunDir[1] * 3.2, 4.4] as V3 }), [day]);
  const { sunAt } = light;
  const look = useMemo<Look>(() => ({ grade: gradeAt(spec.room, day.evening) }), [spec.room, day.evening]);
  // the people stand in front of a mirror; a piece on the wall keeps the room to itself
  const stand = standings(spec, people.heights.length, people.active, standDistance(spec.room));
  const showPeople = !piece && (view.figure || people.eye);
  const eye: Eye | null = !piece && people.eye ? { ...stand[people.active], height: people.heights[people.active] } : null;
  const sun = useRef<THREE.DirectionalLight>(null);
  // null until the graphics context says what the device can hold (onCreated, before the first frame)
  const [tier, setTier] = useState<number | null>(null);
  const step = tier ?? START_TIER;
  // a step pinned from the link holds still: the frame-rate monitor leaves it alone
  const [pinned, setPinned] = useState(false);
  // while the image is being made the view runs at export quality
  const [high, setHigh] = useState(false);
  const q = high ? EXPORT_QUALITY : QUALITY[step];
  // the finishing effects, once their code is here; a step that draws them holds the room back until
  // then the first time, so the picture never changes its colours in front of the visitor
  const wantsPost = tier !== null && q.post;
  const [postReady, setPostReady] = useState(PostView !== null);
  useEffect(() => {
    if (!wantsPost || postReady) return;
    let live = true;
    loadPost().then(() => { if (live) setPostReady(true); }, () => { /* drawn without them */ });
    return () => { live = false; };
  }, [wantsPost, postReady]);
  // what the graphics card is ready to draw: another kind of piece needs programs of its own. The last
  // picture stays while they are built (Ready), instead of the page standing still for them
  const kind = piece?.kind ?? "mirror";
  const [ready, setReady] = useState<string | null>(null), warm = ready === kind;
  const [opened, setOpened] = useState(false);
  const holding = !opened && (tier === null || (wantsPost && !postReady));
  // once open it stays open: a later step up brings its effects when they are here
  if (!holding && !opened) setOpened(true);
  // the real furniture set: its size is chosen once, from the step the device starts on, so the
  // frame-rate monitor stepping up or down never downloads the room again. A phone opens each room
  // on the lite set and moves up to the full one (`refineTo`) only once its step has held (CON-355).
  const [firstLod, setFirstLod] = useState<Quality["setLod"] | null>(null);
  const [refineTo, setRefineTo] = useState<Quality["setLod"] | null>(null);
  const setKey = `${spec.room}/${spec.style}`;
  const [refinedFor, setRefinedFor] = useState<string | null>(null);
  const refined = !!refineTo && refinedFor === setKey;
  const setLod = refined ? refineTo : firstLod;
  const net = (navigator as Navigator & { connection?: Network }).connection;
  const setUrl = setLod && roomSetUrl(spec.room, { setLod }, net, false, spec.style);
  // the lite set stays on screen while the full one downloads, then gives it its place
  const standUrl = refined && firstLod ? roomSetUrl(spec.room, { setLod: firstLod }, net, false, spec.style) : null;
  const [setShown, setSetShown] = useState(false);
  // the full set is fetched when the page is idle, once the lite one has shown for a while on a step
  // that draws the full one; a step down (the monitor) or the image being made holds it back
  const canRefine = !!refineTo && !refined && setShown && QUALITY[step].setLod === refineTo && !high;
  useEffect(() => {
    if (!canRefine) return;
    let idle: number | undefined;
    const go = () => setRefinedFor(setKey);
    const wait = window.setTimeout(() => {
      idle = typeof requestIdleCallback === "function" ? requestIdleCallback(go, { timeout: 3000 }) : window.setTimeout(go, 0);
    }, REFINE_AFTER_MS);
    return () => {
      clearTimeout(wait);
      if (idle !== undefined) { if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle); else clearTimeout(idle); }
    };
  }, [canRefine, setKey]);
  // an empty room draws no set, and a room with no set file (or a slow line) stays on the plain room
  const refining = !outside && !!setUrl && !setShown && spec.decor !== "bare";
  useEffect(() => { onRefine?.(refining); }, [refining, onRefine]);
  useEffect(() => () => onRefine?.(false), [onRefine]);
  const xsCount = mirrors.reduce((n, m) => n + m.qty, 0);
  // up close, or through someone's eyes, the glass fills the view: it gets the sharp reflection
  const resolution = high ? q.reflector : close || eye ? Math.min(2048, 2 * reflectorSize(q, 1)) : reflectorSize(q, xsCount);
  const rb = roomBox(spec);
  const depth = rb.depth / 100, width = rb.width / 100;
  // the orbit turns only as far as keeps the camera inside the side walls where a ready-made view stands;
  // further back KeepInside holds it off them
  const turn = Math.min(ORBIT.maxAzimuth, Math.asin(Math.min(1, Math.max(0, width / 2 - 0.15) / STAND_MAX)));
  const half = Math.max(3.2, width / 2 + 0.2);
  const roomM = useMemo(() => ({ W: rb.width / 100, H: rb.height / 100, D: rb.depth / 100 }), [rb.width, rb.height, rb.depth]);
  // where the view opens, and where "back to the start" goes: on a mirror standing on the floor it
  // makes room for the foot (CON-287). The opening one is kept, so the view never moves with the piece.
  const home = openingPose(!piece && spec.mount === "floor" && floorStand(spec).at !== "on" ? focus : null, spec);
  const [opening] = useState(home);
  // the graphics context can be taken away (memory pressure, a GPU reset, a tab long in the background):
  // show the flat drawing, and a button that starts a fresh view
  const [lost, setLost] = useState(false);
  const [life, setLife] = useState(0);
  // The view that would not start gets a second try that asks the graphics card for the least: no
  // smoothing, no shadows, no preference for the fast card, the lowest step for good. Some old or
  // blocked drivers refuse the first and accept the second.
  const [safe, setSafe] = useState(false);
  useEffect(() => { if (tier !== null) fieldStats.tier(tier); }, [tier]);
  useEffect(() => { if (setShown) fieldStats.set(); }, [setShown]);
  if (lost) return (
    <>
      <Flat reason="context_lost">{fallback}</Flat>
      {retry && <button type="button" className="chip studio-retry" onClick={() => { setLost(false); setReady(null); setSafe(true); setLife((n) => n + 1); }}><span>{retry}</span></button>}
    </>
  );

  return (
    <SceneGuard key={life} fallback={fallback} again={safe ? null : () => { setReady(null); setSafe(true); setLife((n) => n + 1); }}>
      <Canvas
        key={life}
        // drawn only when something changes: a still room costs the device nothing (battery, heat)
        // (and not at all until the graphics card is ready for the first frame)
        frameloop={warm ? "demand" : "never"}
        onCreated={({ gl }) => {
          // reading each shader's log makes the page wait for the graphics card, one shader at a time; the logs are for us
          gl.debug.checkShaderErrors = process.env.NODE_ENV === "development";
          // start on the step this device can hold, before the first frame; the monitor moves it from there
          // a test can pin a step before the page loads (window.__studioTier, scripts/e2e/budget.mjs)
          const pin = (window as unknown as { __studioTier?: number }).__studioTier;
          const device = readDevice(gl.getContext());
          const start = pin === 0 || pin === 1 || pin === 2 ? pin : safe ? 0 : startTier(device);
          // a weak computer stays on the lowest step: trying the next one costs it a long stall each time
          if (start === pin || safe || (start === 0 && !device.touch)) setPinned(true);
          setTier(start);
          fieldStats.tier(start, true);
          const steps = setSteps(QUALITY[start].setLod, device.touch);
          setFirstLod(steps.first);
          setRefineTo(steps.then);
          const c = gl.domElement;
          c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); }, { once: true });
        }}
        // "percentage" is what three draws for "soft" too, but from the start: it used to change its mind on the first frame, and every program was built twice
        shadows={safe ? false : "percentage"} dpr={[1, q.dpr]}
        gl={{ antialias: !safe, powerPreference: safe ? "default" : "high-performance", toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
        camera={{ position: [Math.min(opening.position[0], width / 2 - 0.3), opening.position[1], Math.min(opening.position[2], depth - 0.3)], fov: lensFov(1.6), near: 0.05, far: 30 }}
      >
        <Wake on={warm} />
        <RoomSize.Provider value={roomM}>
        {/* the frame rate decides how hard the view works: fewer pixels and smaller shadows on a slow device */}
        <color attach="background" args={[outside ? facadeSky(day) : wallHex(spec.wall)]} />
        {!holding && (<>
        {!pinned && <StepMonitor tier={step} paused={high} onStep={setTier} />}
        <Lens />
        <Later after={3}><Ready key={kind} straight={!(q.post && postReady)} onReady={() => setReady(kind)} /></Later>
        {/* a bare room, or a room without a baked set, has no set to wait for */}
        <DrawnMark set={outside || setShown || spec.decor === "bare" || (setLod !== null && !setUrl)} />
        <ambientLight intensity={mood.ambient * day.ambient} color={day.lamps > 0.5 ? day.ambientColor : mood.tint} />
        {/* the sun through the window: one soft shadow that follows the hour (its direction, how
            dark, how soft). Its blur is set in cm on the floor and turned into texels for the map
            size, held between 2 and 5 (wider PCF blur costs more taps than it is worth). The map is redrawn
            only when the room changes, and not at all once the sun is down (SunShadow); castShadow itself stays on, because switching it recompiles every
            material in the room (a visible stall the first time the hour crosses sunrise or sunset). */}
        <directionalLight
          key={q.shadow} ref={sun}
          position={sunAt} intensity={mood.sun * day.sun} color={day.sunColor} castShadow shadow-autoUpdate={false}
          shadow-mapSize={[q.shadow, q.shadow]} shadow-bias={-0.0006} shadow-normalBias={0.01}
          shadow-radius={Math.min(5, Math.max(2, (day.shadowSoft / 100) * (q.shadow / (2 * half)) / 2))}
          shadow-intensity={day.shadowDark}
          shadow-camera-left={-half} shadow-camera-right={half} shadow-camera-top={Math.max(3, rb.height / 100)} shadow-camera-bottom={-1}
        />
        <SunShadow sun={sun} up={day.sun > 0.02} />

        {/* a fill from the mirror's side: it lights what the glass looks at */}
        <directionalLight position={[0.8, 2.2, -2]} intensity={1.2 * day.ambient * (1 - 0.6 * day.lamps) + 0.25} color={day.lamps > 0.5 ? "#ffd9a8" : "#ffffff"} />

        {/* studio lights that only exist in reflections: they make brass read as metal */}
        <Later after={2}>
        <Environment resolution={256} frames={1} environmentIntensity={day.env}>
          <color attach="background" args={["#7d776f"]} />
          <Lightformer form="rect" intensity={2} position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 6, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#fff1dc" position={[-4, 1.6, 2]} rotation={[0, Math.PI / 2, 0]} scale={[6, 3, 1]} />
          <Lightformer form="rect" intensity={0.7} color="#dfeaf2" position={[4, 1.6, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[6, 3, 1]} />
        </Environment>
        </Later>

        {outside ? <Facade day={day} half={(piece?.kind === "neon" ? piece.width : 100) / 200} x={(place?.x ?? 0) / 100} /> : <Room room={spec.room} wall={wallHex(spec.wall)} floor={spec.floor} decor={spec.decor} style={spec.style} light={light} stands={stands} xs={xs.length ? xs : [0]} clear={Math.max(0, ...mirrors.map((m) => (m.mount === "floor" ? m.width / 200 : 0)))} half={piece && !others.length ? 0.5 : widest / 200} setUrl={setUrl} standUrl={standUrl} onSet={setSetShown} />}
        {/* soft dark where things touch the floor; drawn once per arrangement, not every frame */}
        <group name={PAINTED_SHADOW}>
        <ContactShadows
          // drawn again once the real set shows (its pieces carry their own baked shadow: this one goes lighter)
          key={`${spec.room}-${setShown}-${spec.mount}-${spec.shape}-${spec.width}-${spec.height}-${spec.x}-${spec.qty}-${spec.arr}-${spec.gap}-${spec.ww}-${spec.wh}-${spec.custom?.mm.join(" ") ?? ""}-${othersKey}`}
          position={[0, 0.003, depth / 2]} scale={[width, depth]} resolution={512} frames={1}
          // with the set it only grounds what has no baked shadow of its own: faint, short, never a second dark layer
          blur={2.6} far={setShown ? 0.5 : 0.9} opacity={setShown ? 0.14 : 0.45} color="#3b2c20"
        />
        </group>
        <Later after={1}>
        <Straight.Provider value={!(q.post && postReady)}>
        {/* every sign on the wall, the one in hand and the others, knows the hour and the switch */}
        <LightCtx.Provider value={light}>
        <SignsOff.Provider value={view.off}>
        {piece ? <Hung box={held} woods={woods}><PieceOnWall p={piece} image={pieceImage} at={place} rot={rot} onPlace={onPlacePiece ?? (() => {})} hand={hand} /></Hung> : (
          <>
            <MirrorRow spec={spec} view={view} onPlace={onPlace} resolution={resolution} woods={woods} hand={hand} />
            <Shots spec={spec} close={close} eye={eye} lift={lift} />
          </>
        )}
        {others.map((o) => (
          <OtherOnWall key={o.index} o={o} view={view} resolution={resolution} woods={woods} hand={hand} />
        ))}
        </SignsOff.Provider>
        </LightCtx.Provider>
        </Straight.Provider>
        </Later>
        {inDoor() && <ComeIn />}
        <ViewMove aim={aim} box={focus} home={home} side={sideClear(spec.room)} />
        <Exporter onReady={onCapture} setHigh={setHigh} look={look} />
        <Budget tier={step} />
        <FieldProbe high={high} />
        {label && <Described label={label} />}
        {/* the close-up is about the finish: the plan marks would only cut across it */}
        {view.dims && !close && !eye && (piece ? focus && <Dimensions b={focus} onWall lift={lift} /> : <Dimensions b={mirrorBox(spec)} onWall={spec.mount === "wall"} lift={lift} />)}
        {hand.moving && focus && <HeldOutline b={focus} rot={piece ? rot : 0} lift={lift} />}
        <TapAway hand={hand} />
        <Steer turn={turn} />
        {guides.length > 0 && <Guides lines={guides} />}
        {showPeople && stand.map((at, i) => <Person key={i} height={people.heights[i]} x={at.x} z={at.z} />)}
        <KeepInside room={spec.room} />

        <OrbitControls
          makeDefault enablePan={false} enableDamping dampingFactor={0.08}
          target={opening.target}
          minDistance={ORBIT.minDistance} maxDistance={ORBIT.maxDistance}
          minAzimuthAngle={-turn} maxAzimuthAngle={turn}
          minPolarAngle={ORBIT.minPolar} maxPolarAngle={ORBIT.maxPolar}
        />

        {q.post && postReady && PostView && <PostView ao={q.ao} msaa={q.ao === "full"} room={spec.room} evening={day.evening} />}
        </>)}
        </RoomSize.Provider>
      </Canvas>
    </SceneGuard>
  );
}
