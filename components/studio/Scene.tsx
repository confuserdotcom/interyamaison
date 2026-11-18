"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Canvas, type ThreeEvent, useThree } from "@react-three/fiber";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { type V3, closeup } from "@/lib/closeup";
import { eyeShot, standDistance, standings } from "@/lib/visibility";
import { type MirrorSpec, centres, placement } from "@/lib/mirror";
import { EXPORT_QUALITY, QUALITY, START_TIER, reflectorSize, stepDown, stepUp } from "@/lib/quality";
import { WALLS, roomSize } from "@/lib/rooms";
import { CameraRig } from "./CameraRig";
import { type Capture, capture } from "./exportImage";
import { type Kick, MirrorModel } from "./MirrorModel";
import { Person } from "./Person";
import { Box, Room, moodOf } from "./rooms";

export type View = { steam: boolean; evening: boolean; figure: boolean; dims: boolean };
/** The people in front of the mirror: their heights in cm, who stands in front, and whether we look through their eyes. */
export type People = { heights: number[]; active: number; eye: boolean };
type Eye = { x: number; z: number; height: number };
type Place = (x: number, y: number) => void;

/** The mirrors, and the hand that moves them: drag to place, tap to swing. */
function MirrorRow({ spec, view, onPlace, resolution }: { spec: MirrorSpec; view: View; onPlace: Place; resolution: number }) {
  const get = useThree((s) => s.get);
  // while a mirror is being moved, the room must not turn with it
  const orbit = (on: boolean) => {
    const { controls, camera } = get();
    const c = controls as { enabled: boolean } | null;
    // during the close-up the camera rig holds the view: the orbit stays off
    if (c) c.enabled = on && !camera.userData.held;
  };
  const [kick, setKick] = useState<Kick>({ id: 0, push: 0 });
  const wall = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  /** where the pointer meets the wall, in metres */
  const onWall = (e: ThreeEvent<PointerEvent>) => e.ray.intersectPlane(wall, new THREE.Vector3());
  const drag = useRef<{ x0: number; y0: number; hx: number; hy: number; moved: boolean; dir: number } | null>(null);
  const xs = centres(spec).map((c) => c / 100);

  const down = (e: ThreeEvent<PointerEvent>) => {
    const hit = onWall(e);
    if (!hit) return;
    e.stopPropagation();
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    orbit(false);
    drag.current = { x0: spec.x, y0: spec.y, hx: hit.x, hy: hit.y, moved: false, dir: 0 };
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    const hit = d && onWall(e);
    if (!d || !hit) return;
    const dx = hit.x - d.hx, dy = hit.y - d.hy;
    if (!d.moved && Math.hypot(dx, dy) < 0.02) return;
    d.moved = true;
    d.dir = Math.sign(dx) || d.dir;
    onPlace(d.x0 + dx * 100, d.y0 + dy * 100);
  };

  const up = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture(e.pointerId);
    orbit(true);
    // let go after a slide and it keeps a little of the movement; a tap pushes the side you touched
    const push = d.moved ? d.dir * 0.22 : (d.hx >= spec.x / 100 ? -1 : 1) * 0.3;
    setKick((k) => ({ id: k.id + 1, push }));
  };

  return (
    <group onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {xs.map((x, i) => (
        <MirrorModel key={i} spec={spec} x={x} steam={view.steam} evening={view.evening} kick={kick} resolution={resolution} />
      ))}
    </group>
  );
}

/** A small paper tag painted on the wall. */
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
    <mesh position={at}>
      <planeGeometry args={[0.44, 0.11]} />
      <meshBasicMaterial map={map} transparent toneMapped={false} />
    </mesh>
  );
}

/** Width, height and distance from the floor, drawn on the wall like on a plan. */
function Dimensions({ spec }: { spec: MirrorSpec }) {
  const w = spec.width / 100, h = spec.height / 100;
  const { base } = placement(spec);
  const x = centres(spec)[0] / 100;
  const left = x - w / 2 - 0.12, under = base - 0.1;
  const line = "#7a5c33";
  return (
    <group position={[0, 0, 0.012]}>
      <Box at={[left, base + h / 2, 0]} size={[0.006, h, 0.002]} color={line} />
      <Box at={[left, base, 0]} size={[0.06, 0.006, 0.002]} color={line} />
      <Box at={[left, base + h, 0]} size={[0.06, 0.006, 0.002]} color={line} />
      <Label at={[left - 0.26, base + h / 2, 0.001]} text={`${spec.height} cm`} />
      {spec.mount === "wall" && (
        <>
          <Box at={[x, under, 0]} size={[w, 0.006, 0.002]} color={line} />
          <Box at={[x - w / 2, under, 0]} size={[0.006, 0.06, 0.002]} color={line} />
          <Box at={[x + w / 2, under, 0]} size={[0.006, 0.06, 0.002]} color={line} />
          <Label at={[x, under - 0.08, 0.001]} text={`${spec.width} cm`} />
          <Label at={[left - 0.26, base / 2, 0.03]} text={`↕ ${spec.y} cm`} soft />
        </>
      )}
    </group>
  );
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
function Shots({ spec, close, eye }: { spec: MirrorSpec; close: boolean; eye: Eye | null }) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const { shape, width, height, x, qty, mount, y, frame, wallW, wallH, custom } = spec;
  const near = useMemo(
    () => closeup({ shape, width, height, x, qty, mount, y, frame, wallW, wallH, custom }, aspect),
    [shape, width, height, x, qty, mount, y, frame, wallW, wallH, custom, aspect],
  );
  const ex = eye?.x, ez = eye?.z, eh = eye?.height;
  const eyes = useMemo(
    () => (ex === undefined || ez === undefined || eh === undefined ? null : eyeShot({ shape, width, height, x, qty, mount, y, frame, wallW, custom }, eh, { x: ex, z: ez })),
    [shape, width, height, x, qty, mount, y, frame, wallW, custom, ex, ez, eh],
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
function Exporter({ onReady, setHigh }: { onReady: (c: Capture | null) => void; setHigh: (on: boolean) => void }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    onReady(({ strip }) => capture(get, setHigh, strip));
    return () => onReady(null);
  }, [get, onReady, setHigh]);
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

type Props = {
  spec: MirrorSpec; view: View; people: People; onPlace: Place; fallback: ReactNode; close: boolean; onCapture: (c: Capture | null) => void;
  /** what the picture shows, for someone who cannot see it */
  label: string;
};

export default function Scene({ spec, view, people, onPlace, fallback, close, onCapture, label }: Props) {
  const mood = moodOf(spec.room);
  const dusk = view.evening ? 0.32 : 1;
  const xs = centres(spec).map((c) => c / 100);
  const stand = standings(spec, people.heights.length, people.active, standDistance(spec.room));
  const showPeople = view.figure || people.eye;
  const eye: Eye | null = people.eye ? { ...stand[people.active], height: people.heights[people.active] } : null;
  const [tier, setTier] = useState(START_TIER);
  // while the image is being made the view runs at export quality
  const [high, setHigh] = useState(false);
  const q = high ? EXPORT_QUALITY : QUALITY[tier];
  const xsCount = spec.qty;
  // up close, or through someone's eyes, the glass fills the view: it gets the sharp reflection
  const resolution = high ? q.reflector : close || eye ? Math.min(2048, 2 * reflectorSize(q, 1)) : reflectorSize(q, xsCount);
  const { wallW, wallH } = spec;
  const size = useMemo(() => roomSize({ wallW, wallH }), [wallW, wallH]);
  const depth = size.depth / 100, width = size.width / 100;
  // the orbit turns only as far as keeps the camera inside the side walls, at its furthest
  const turn = Math.min(0.95, Math.asin(Math.min(1, Math.max(0, width / 2 - 0.15) / 3.95)));
  const half = Math.max(3.2, width / 2 + 0.2);

  return (
    <Canvas
      shadows="soft" dpr={[1, q.dpr]} fallback={fallback}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
      camera={{ position: [Math.min(1.2, width / 2 - 0.3), 1.5, 3.7], fov: 52, near: 0.05, far: 30 }}
    >
      {/* the frame rate decides how hard the view works: fewer pixels and smaller shadows on a slow device */}
      <PerformanceMonitor onDecline={() => { if (!high) setTier(stepDown); }} onIncline={() => setTier(stepUp)} flipflops={3} onFallback={() => setTier(0)} />
      <color attach="background" args={[WALLS[spec.wall]]} />
      <ambientLight intensity={mood.ambient * (view.evening ? 0.45 : 1)} color={view.evening ? "#ffe6c4" : mood.tint} />
      <directionalLight
        key={q.shadow}
        position={[-1.4, 2.6, 4.4]} intensity={mood.sun * dusk} color={view.evening ? "#ffd9a8" : mood.tint} castShadow
        shadow-mapSize={[q.shadow, q.shadow]} shadow-bias={-0.0004} shadow-normalBias={0.004} shadow-radius={6}
        shadow-camera-left={-half} shadow-camera-right={half} shadow-camera-top={Math.max(3, size.height / 100)} shadow-camera-bottom={-1}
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

      <Room room={spec.room} wall={WALLS[spec.wall]} evening={view.evening} xs={xs} size={size} />
      {/* soft dark where things touch the floor; drawn once per arrangement, not every frame */}
      <ContactShadows
        key={`${spec.room}-${spec.mount}-${spec.shape}-${spec.width}-${spec.height}-${spec.x}-${spec.qty}-${spec.wallW}-${spec.wallH}-${spec.custom?.mm.join(" ") ?? ""}`}
        position={[0, 0.003, depth / 2]} scale={[width, depth]} resolution={512} frames={1}
        blur={2.4} far={0.9} opacity={0.5} color="#3b2c20"
      />
      <MirrorRow spec={spec} view={view} onPlace={onPlace} resolution={resolution} />
      <Shots spec={spec} close={close} eye={eye} />
      <Exporter onReady={onCapture} setHigh={setHigh} />
      <Described label={label} />
      {/* the close-up is about the finish: the plan marks would only cut across it */}
      {view.dims && !close && !eye && <Dimensions spec={spec} />}
      {showPeople && stand.map((at, i) => <Person key={i} height={people.heights[i]} x={at.x} z={at.z} />)}

      <OrbitControls
        makeDefault enablePan={false} enableDamping dampingFactor={0.08}
        target={[0, 1.35, 0]}
        minDistance={1.6} maxDistance={3.95}
        minAzimuthAngle={-turn} maxAzimuthAngle={turn}
        minPolarAngle={1.05} maxPolarAngle={1.62}
      />

      {/* only colours brighter than white glow: lamps and LEDs, never the walls */}
      {q.post && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1.6} luminanceSmoothing={0.3} intensity={0.7} radius={0.7} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
