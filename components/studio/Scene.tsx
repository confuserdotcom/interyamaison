"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { type V3, closeup } from "@/lib/closeup";
import { type MirrorSpec, placement, spots } from "@/lib/mirror";
import { EXPORT_QUALITY, QUALITY, START_TIER, reflectorSize, stepDown, stepUp } from "@/lib/quality";
import { roomBox, wallHex } from "@/lib/rooms";
import { type Aim, CameraRig, ViewMove } from "./CameraRig";
import { type Capture, capture } from "./exportImage";
import { type Kick, MirrorModel } from "./MirrorModel";
import { Box, Room, RoomSize, moodOf, useRoomSize } from "./rooms";
import { type At, PieceModel } from "./PieceModel";
import { type Box as WallBox, type Guide, pieceSize } from "@/lib/placement";
import type { PieceSpec } from "@/lib/shop/pieces";

export type View = { steam: boolean; evening: boolean; figure: boolean; dims: boolean };
/** a move asked for by the hand, in cm; `done` once it lets go (one step for undo) */
export type Place = (x: number, y: number, done?: boolean) => void;

/**
 * The hand on the wall: press on a piece and drag it, in cm from where it started.
 * While it moves the room must not turn with it. `onEnd` says whether it slid
 * (and which way) or was only tapped, and where.
 */
function useWallDrag(start: () => { x: number; y: number }, onPlace: Place, onEnd?: (moved: boolean, dir: number, hx: number) => void) {
  const get = useThree((s) => s.get);
  const orbit = (on: boolean) => {
    const { controls, camera } = get();
    const c = controls as { enabled: boolean } | null;
    // during the close-up the camera rig holds the view: the orbit stays off
    if (c) c.enabled = on && !camera.userData.held;
  };
  const wall = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  /** where the pointer meets the wall, in metres */
  const onWall = (e: ThreeEvent<PointerEvent>) => e.ray.intersectPlane(wall, new THREE.Vector3());
  const drag = useRef<{ x0: number; y0: number; hx: number; hy: number; moved: boolean; dir: number; last: [number, number] } | null>(null);

  const down = (e: ThreeEvent<PointerEvent>) => {
    const hit = onWall(e);
    if (!hit) return;
    e.stopPropagation();
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    orbit(false);
    const { x, y } = start();
    drag.current = { x0: x, y0: y, hx: hit.x, hy: hit.y, moved: false, dir: 0, last: [x, y] };
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    const hit = d && onWall(e);
    if (!d || !hit) return;
    const dx = hit.x - d.hx, dy = hit.y - d.hy;
    if (!d.moved && Math.hypot(dx, dy) < 0.02) return;
    d.moved = true;
    d.dir = Math.sign(dx) || d.dir;
    d.last = [d.x0 + dx * 100, d.y0 + dy * 100];
    onPlace(d.last[0], d.last[1]);
  };

  const up = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture(e.pointerId);
    orbit(true);
    if (d.moved) onPlace(d.last[0], d.last[1], true);
    onEnd?.(d.moved, d.dir, d.hx);
  };

  return { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up };
}

/** The mirrors, and the hand that moves them: drag to place, tap to swing. */
function MirrorRow({ spec, view, onPlace, resolution }: { spec: MirrorSpec; view: View; onPlace: Place; resolution: number }) {
  const [kick, setKick] = useState<Kick>({ id: 0, push: 0 });
  const at = spots(spec);
  const hand = useWallDrag(() => ({ x: spec.x, y: spec.y }), onPlace, (moved, dir, hx) => {
    // let go after a slide and it keeps a little of the movement; a tap pushes the side you touched
    const push = moved ? dir * 0.22 : (hx >= spec.x / 100 ? -1 : 1) * 0.3;
    setKick((k) => ({ id: k.id + 1, push }));
  });

  return (
    <group {...hand}>
      {at.map((p, i) => (
        <MirrorModel key={i} spec={spec} x={p.x / 100} dy={p.dy / 100} steam={view.steam} evening={view.evening} kick={kick} resolution={resolution} />
      ))}
    </group>
  );
}

/** A piece other than a mirror, and the hand that moves it. */
function PieceOnWall({ p, image, at, rot = 0, onPlace }: { p: PieceSpec; image?: string; at: At | null; rot?: number; onPlace: Place }) {
  const hand = useWallDrag(() => at ?? { x: 0, y: 0 }, onPlace);
  // wallpaper covers the wall: nothing to move
  if (!at) return <PieceModel p={p} image={image} at={null} />;
  // the tilt turns the piece round its own middle, clockwise for a positive angle
  const size = pieceSize(p);
  const cx = at.x / 100, cy = (at.y + (size?.h ?? 0) / 2) / 100;
  return (
    <group {...hand}>
      <group position={[cx, cy, 0]} rotation-z={(-rot * Math.PI) / 180}>
        <group position={[-cx, -cy, 0]}><PieceModel p={p} image={image} at={at} /></group>
      </group>
    </group>
  );
}

/** The camera never leaves the room, whatever its size: after the orbit and the camera moves, it is kept inside the walls. */
function KeepInside() {
  const { W, H, D } = useRoomSize();
  useFrame(({ camera }) => {
    const p = camera.position;
    const x = Math.max(-W / 2 + 0.15, Math.min(W / 2 - 0.15, p.x));
    const y = Math.max(0.3, Math.min(H - 0.1, p.y));
    const z = Math.max(0.3, Math.min(D - 0.15, p.z));
    if (x !== p.x || y !== p.y || z !== p.z) p.set(x, y, z);
  });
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

/** A small paper tag on the wall, always readable. */
function Label({ at, text, soft = false }: { at: [number, number, number]; text: string; soft?: boolean }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 128;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fafaf7"; g.strokeStyle = "#7a5c33"; g.lineWidth = 5;
    if (soft) g.setLineDash([14, 10]);
    g.beginPath(); g.roundRect(6, 6, 500, 116, 58); g.fill(); g.stroke();
    g.fillStyle = "#2b2420"; g.font = "700 64px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 256, 68);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [text, soft]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    // drawn over the furniture, like a note on a plan: a console under the mirror must not hide its width
    <mesh position={at} renderOrder={10}>
      <planeGeometry args={[0.44, 0.11]} />
      <meshBasicMaterial map={map} transparent toneMapped={false} depthTest={false} />
    </mesh>
  );
}

/** Width, height and distance from the floor, drawn on the wall like on a plan. */
function Dimensions({ b, onWall }: { b: WallBox; onWall: boolean }) {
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
  const line = "#7a5c33";
  return (
    <group position={[0, 0, 0.012]}>
      <Box at={[left, base + h / 2, 0]} size={[0.006, h, 0.002]} color={line} />
      <Box at={[left, base, 0]} size={[0.06, 0.006, 0.002]} color={line} />
      <Box at={[left, base + h, 0]} size={[0.06, 0.006, 0.002]} color={line} />
      <Label at={[tag, tagY, 0.001]} text={`${side === "above" ? "h " : ""}${Math.round(b.h)} cm`} />
      {onWall && (
        <>
          <Box at={[x, under, 0]} size={[w, 0.006, 0.002]} color={line} />
          <Box at={[x - w / 2, under, 0]} size={[0.006, 0.06, 0.002]} color={line} />
          <Box at={[x + w / 2, under, 0]} size={[0.006, 0.06, 0.002]} color={line} />
          <Label at={[x, under - 0.08, 0.001]} text={`${Math.round(b.w)} cm`} />
          <Label at={[side === "above" ? x : tag, base / 2, 0.03]} text={`↕ ${Math.round(b.y)} cm`} soft />
        </>
      )}
    </group>
  );
}

/** The first mirror of a set, as a box on the wall, in cm. */
function firstMirror(spec: MirrorSpec): WallBox {
  const first = spots(spec)[0];
  return { x: first.x, y: placement(spec).base * 100 + first.dy, w: spec.width, h: spec.height };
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

/** Someone 1.70 m tall, to judge the size. */
function Figure({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.75]}>
      <mesh position={[0, 0.76, 0]} castShadow>
        <capsuleGeometry args={[0.17, 1.18, 8, 20]} />
        <meshStandardMaterial color="#b9aea2" roughness={1} />
      </mesh>
      <mesh position={[0, 1.585, 0]} castShadow>
        <sphereGeometry args={[0.115, 24, 16]} />
        <meshStandardMaterial color="#b9aea2" roughness={1} />
      </mesh>
    </group>
  );
}

/** The finish close-up: the camera move and the vase it brings into the reflection. */
function Closeup({ spec, on }: { spec: MirrorSpec; on: boolean }) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const { shape, width, height, x, qty, mount, y, frame, arr, gap, ww, wh } = spec;
  const shot = useMemo(
    () => closeup({ shape, width, height, x, qty, mount, y, frame, arr, gap, ww, wh }, aspect),
    [shape, width, height, x, qty, mount, y, frame, arr, gap, ww, wh, aspect],
  );
  return (
    <>
      <CameraRig on={on} shot={shot} />
      {on && <Vase at={shot.vase} />}
    </>
  );
}

/** Hands the page a way to make the downloadable image, once the scene is there. */
function Exporter({ onReady, setHigh }: { onReady: (c: Capture | null) => void; setHigh: (on: boolean) => void }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    onReady(({ strip }) => capture(get, setHigh, strip));
    return () => onReady(null);
  }, [get, onReady, setHigh]);
  return null;
}

type Props = {
  spec: MirrorSpec; view: View; onPlace: Place; fallback: ReactNode; close: boolean; onCapture: (c: Capture | null) => void;
  piece?: PieceSpec | null; pieceImage?: string; place?: At | null; onPlacePiece?: Place; guides?: Guide[];
  aim?: Aim | null; focus?: WallBox | null; rot?: number;
  /** the label of the button that starts the view again after the graphics context was lost */
  retry?: string;
};

export default function Scene({ spec, view, onPlace, fallback, close, onCapture, piece, pieceImage, place = null, onPlacePiece, guides = [], aim = null, focus = null, rot = 0, retry }: Props) {
  const mood = moodOf(spec.room);
  const dusk = view.evening ? 0.32 : 1;
  const edge = Math.max(...spots(spec).map((p) => p.x)) / 100 + spec.width / 200;
  const [tier, setTier] = useState(START_TIER);
  // while the image is being made the view runs at export quality
  const [high, setHigh] = useState(false);
  const q = high ? EXPORT_QUALITY : QUALITY[tier];
  const xsCount = spec.qty;
  const resolution = high ? q.reflector : close ? Math.min(2048, 2 * reflectorSize(q, 1)) : reflectorSize(q, xsCount);
  const rb = roomBox(spec);
  const depth = rb.depth / 100, width = rb.width / 100;
  const roomM = useMemo(() => ({ W: rb.width / 100, H: rb.height / 100, D: rb.depth / 100 }), [rb.width, rb.height, rb.depth]);
  // the graphics context can be taken away (memory pressure, a GPU reset, a tab long in the background):
  // show the flat drawing, and a button that starts a fresh view
  const [lost, setLost] = useState(false);
  const [life, setLife] = useState(0);
  if (lost) return (
    <>
      {fallback}
      {retry && <button type="button" className="chip studio-retry" onClick={() => { setLost(false); setLife((n) => n + 1); }}><span>{retry}</span></button>}
    </>
  );

  return (
    <Canvas
      key={life}
      onCreated={({ gl }) => {
        const c = gl.domElement;
        c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); }, { once: true });
      }}
      shadows="soft" dpr={[1, q.dpr]} fallback={fallback}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
      camera={{ position: [1.2, 1.5, 3.7], fov: 52, near: 0.05, far: 30 }}
    >
      <RoomSize.Provider value={roomM}>
      {/* the frame rate decides how hard the view works: fewer pixels and smaller shadows on a slow device */}
      <PerformanceMonitor onDecline={() => { if (!high) setTier(stepDown); }} onIncline={() => setTier(stepUp)} flipflops={3} onFallback={() => setTier(0)} />
      <color attach="background" args={[wallHex(spec.wall)]} />
      <ambientLight intensity={mood.ambient * (view.evening ? 0.45 : 1)} color={view.evening ? "#ffe6c4" : mood.tint} />
      <directionalLight
        key={q.shadow}
        position={[-1.4, 2.6, 4.4]} intensity={mood.sun * dusk} color={view.evening ? "#ffd9a8" : mood.tint} castShadow
        shadow-mapSize={[q.shadow, q.shadow]} shadow-bias={-0.0004} shadow-normalBias={0.004} shadow-radius={6}
        shadow-camera-left={-3.2} shadow-camera-right={3.2} shadow-camera-top={3} shadow-camera-bottom={-1}
      />

      {/* a fill from the mirror's side: it lights what the glass looks at */}
      <directionalLight position={[0.8, 2.2, -2]} intensity={1.2 * dusk + 0.25} color={view.evening ? "#ffd9a8" : "#ffffff"} />

      {/* studio lights that only exist in reflections: they make brass read as metal */}
      <Environment resolution={256} frames={1} environmentIntensity={view.evening ? 0.4 : 1}>
        <color attach="background" args={["#7d776f"]} />
        <Lightformer form="rect" intensity={2} position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#fff1dc" position={[-4, 1.6, 2]} rotation={[0, Math.PI / 2, 0]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#dfeaf2" position={[4, 1.6, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[6, 3, 1]} />
      </Environment>

      <Room room={spec.room} wall={wallHex(spec.wall)} evening={view.evening} xs={piece ? [(place?.x ?? 0) / 100] : spots(spec).map((p) => p.x / 100)} />
      {/* soft dark where things touch the floor; drawn once per arrangement, not every frame */}
      <ContactShadows
        key={`${spec.room}-${spec.mount}-${spec.shape}-${spec.width}-${spec.height}-${spec.x}-${spec.qty}`}
        position={[0, 0.003, depth / 2]} scale={[width, depth]} resolution={512} frames={1}
        blur={2.4} far={0.9} opacity={0.5} color="#3b2c20"
      />
      {piece ? <PieceOnWall p={piece} image={pieceImage} at={place} rot={rot} onPlace={onPlacePiece ?? (() => {})} /> : (
        <>
          <MirrorRow spec={spec} view={view} onPlace={onPlace} resolution={resolution} />
          <Closeup spec={spec} on={close} />
        </>
      )}
      <ViewMove aim={aim} box={focus} />
      <Exporter onReady={onCapture} setHigh={setHigh} />
      {/* the close-up is about the finish: the plan marks would only cut across it */}
      {view.dims && !close && (piece ? focus && <Dimensions b={focus} onWall /> : <Dimensions b={firstMirror(spec)} onWall={spec.mount === "wall"} />)}
      {guides.length > 0 && <Guides lines={guides} />}
      {view.figure && <Figure x={Math.min(edge + 0.5, width / 2 - 0.3)} />}
      <KeepInside />

      <OrbitControls
        makeDefault enablePan={false} enableDamping dampingFactor={0.08}
        target={[0, 1.35, 0]}
        minDistance={1.6} maxDistance={3.95}
        minAzimuthAngle={-0.95} maxAzimuthAngle={0.95}
        minPolarAngle={1.05} maxPolarAngle={1.62}
      />

      {/* only colours brighter than white glow: lamps and LEDs, never the walls */}
      {q.post && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1.6} luminanceSmoothing={0.3} intensity={0.7} radius={0.7} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
      </RoomSize.Provider>
    </Canvas>
  );
}
