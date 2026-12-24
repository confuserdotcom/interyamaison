"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLY, type Shot, ease } from "@/lib/closeup";
import { type CameraView, type Pose as ViewPose, cameraPose } from "@/lib/camera";
import type { Box } from "@/lib/placement";
import { type Door, doorState, onDoor } from "@/lib/door";
import { useRoomSize } from "./rooms";

type Controls = { enabled: boolean; target: THREE.Vector3; update: () => void };
type Pose = { position: THREE.Vector3; target: THREE.Vector3 };
type Flight = { from: Pose; to: "shot" | Pose; t: number };

/**
 * Flies the camera to the finish close-up and back. While it is away, or on
 * the way, the room's orbit is held off (the camera carries `userData.held`,
 * which the mirror drag reads too), so nothing else moves the camera; back
 * in the room, the visitor's own view is where they left it.
 */
export function CameraRig({ on, shot }: { on: boolean; shot: Pick<Shot, "position" | "target"> }) {
  const get = useThree((s) => s.get);
  const saved = useRef<Pose | null>(null);
  const flight = useRef<Flight | null>(null);
  const zoomed = useRef(false);
  const live = useMemo(() => ({ position: new THREE.Vector3(...shot.position), target: new THREE.Vector3(...shot.target) }), [shot]);

  useEffect(() => {
    const { camera, controls: c } = get();
    const controls = c as unknown as Controls | null;
    if (!controls || on === zoomed.current) return;
    zoomed.current = on;
    const here = { position: camera.position.clone(), target: controls.target.clone() };
    if (on) {
      // remember the room view only when leaving it, not when turning round mid-flight
      if (!flight.current) saved.current = here;
      flight.current = { from: here, to: "shot", t: 0 };
    } else if (saved.current) {
      flight.current = { from: here, to: saved.current, t: 0 };
    }
    camera.userData.held = true;
    controls.enabled = false;
    get().invalidate();
  }, [on, get]);

  // Taken away while close or on the way (another kind of piece replaces the mirror, so the
  // rig goes in the same render as the close-up ends): put the room view back at once and
  // hand the orbit back, or the camera would stay at the corner with the orbit held off.
  useEffect(() => () => {
    if (!zoomed.current && !flight.current) return;
    const { camera, controls: c, invalidate } = get();
    const controls = c as unknown as Controls | null;
    const home = saved.current;
    if (home) {
      camera.position.copy(home.position);
      controls?.target.copy(home.target);
      camera.lookAt(home.target);
    }
    zoomed.current = false;
    flight.current = null;
    camera.userData.held = false;
    if (controls) {
      controls.enabled = true;
      controls.update();
    }
    invalidate();
  }, [get]);

  useFrame((state, dt) => {
    const camera = state.camera;
    const controls = state.controls as unknown as Controls | null;
    if (!controls) return;
    const f = flight.current;
    if (!f && !zoomed.current) return;
    controls.enabled = false;
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pos: THREE.Vector3, tgt: THREE.Vector3;
    if (f) {
      f.t = reduce ? FLY : f.t + Math.min(dt, 0.05);
      const k = ease(f.t / FLY);
      const to = f.to === "shot" ? live : f.to;
      pos = f.from.position.clone().lerp(to.position, k);
      tgt = f.from.target.clone().lerp(to.target, k);
      if (f.t >= FLY) flight.current = null;
    } else {
      // already close: a new option or size slides the view, it does not fly again
      const k = reduce ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 8);
      pos = camera.position.clone().lerp(live.position, k);
      tgt = controls.target.clone().lerp(live.target, k);
    }
    // the view is drawn on demand: ask for the next frame while it still moves
    if (flight.current || pos.distanceToSquared(camera.position) > 1e-10 || tgt.distanceToSquared(controls.target) > 1e-10) state.invalidate();
    camera.position.copy(pos);
    controls.target.copy(tgt);
    camera.lookAt(tgt);
    if (!flight.current && !zoomed.current) {
      // home: the room's orbit takes over from exactly here
      camera.userData.held = false;
      controls.enabled = true;
      controls.update();
    }
  });

  return null;
}

export type Aim = { view: CameraView; n: number };

/**
 * Flies the room camera to a ready-made view (front, three-quarter, fit the piece, back home)
 * each time a view button is pressed (`aim.n` counts the presses, so the same button works
 * twice). The orbit is held off on the way and takes over from exactly where it lands.
 */
export function ViewMove({ aim, box, home, side }: { aim: Aim | null; box: Box | null; home: ViewPose; side: number }) {
  const get = useThree((s) => s.get);
  const room = useRoomSize();
  const flight = useRef<{ from: Pose; to: Pose; t: number } | null>(null);
  const seen = useRef(0);
  const boxRef = useRef(box);
  const homeRef = useRef(home);
  useEffect(() => { boxRef.current = box; homeRef.current = home; }, [box, home]);

  useEffect(() => {
    if (!aim || aim.n === seen.current) return;
    seen.current = aim.n;
    const { camera, controls: c, size } = get();
    const controls = c as unknown as Controls | null;
    if (!controls || camera.userData.held) return;
    const to = cameraPose(aim.view, boxRef.current, size.width / Math.max(1, size.height), { ww: room.W * 100, wh: room.H * 100 }, homeRef.current, side);
    flight.current = {
      from: { position: camera.position.clone(), target: controls.target.clone() },
      to: { position: new THREE.Vector3(...to.position), target: new THREE.Vector3(...to.target) },
      t: 0,
    };
    camera.userData.held = true;
    controls.enabled = false;
    get().invalidate();
    // (the room's size only matters for the next press: the same press never flies twice)
  }, [aim, get, room.W, room.H, side]);

  useFrame((state, dt) => {
    const f = flight.current;
    const controls = state.controls as unknown as Controls | null;
    if (!f || !controls) return;
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    f.t = reduce ? FLY : f.t + Math.min(dt, 0.05);
    const k = ease(f.t / FLY);
    const tgt = f.from.target.clone().lerp(f.to.target, k);
    state.camera.position.copy(f.from.position.clone().lerp(f.to.position, k));
    controls.target.copy(tgt);
    state.camera.lookAt(tgt);
    state.invalidate();
    if (f.t >= FLY) {
      flight.current = null;
      state.camera.userData.held = false;
      controls.enabled = true;
      controls.update();
    }
  });

  return null;
}

/** the slow turn of the view in the home page's window, in radians and seconds, how much further back it stands, and the way home when the visitor comes in */
const DRIFT = { angle: 0.3, period: 26, back: 0.18, home: 1.7 };

/**
 * In the home page's window onto the studio (lib/door.ts) the view turns slowly round the piece while it
 * is on screen, so it reads as a room and not as a photo. When the visitor comes in, the camera swings
 * home while the window grows, and the orbit takes over from there. Off screen, or under reduced motion, it is still.
 */
export function Drift() {
  const get = useThree((s) => s.get);
  const move = useRef<{ base: Pose; t: number; k: number } | null>(null);
  const timer = useRef(0);
  // the first time a picture still covers the view; later it eases out from where the visitor left it
  const been = useRef(false);

  useEffect(() => {
    const wake = () => get().invalidate();
    wake();
    const off = onDoor(wake);
    return () => { off(); clearTimeout(timer.current); };
  }, [get]);

  useFrame((state, dt) => {
    const door: Door | null = doorState();
    const controls = state.controls as unknown as Controls | null;
    if (!door || door === "away") return;
    if (!controls) { state.invalidate(); return; }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shut = door === "shut";
    if (!move.current) {
      if (!shut || reduce) return;
      move.current = { base: { position: state.camera.position.clone(), target: controls.target.clone() }, t: 0, k: been.current ? 0 : 1 };
      been.current = true;
      state.camera.userData.held = true;
      controls.enabled = false;
    }
    const m = move.current, step = Math.min(dt, 0.1);
    if (shut) { m.t += step; m.k = Math.min(1, m.k + step / (2 * DRIFT.home)); } else m.k = Math.max(0, m.k - step / DRIFT.home);
    const away = ease(m.k), turn = DRIFT.angle * Math.cos((m.t / DRIFT.period) * Math.PI * 2) * away;
    const arm = m.base.position.clone().sub(m.base.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).multiplyScalar(1 + DRIFT.back * away);
    state.camera.position.copy(m.base.target).add(arm);
    controls.target.copy(m.base.target);
    state.camera.lookAt(m.base.target);
    if (shut || m.k > 0) {
      // shut, about 30 pictures a second are enough and leave the page free to scroll
      if (shut) { clearTimeout(timer.current); timer.current = window.setTimeout(() => get().invalidate(), 30); } else state.invalidate();
      return;
    }
    move.current = null;
    state.camera.userData.held = false;
    controls.enabled = true;
    controls.update();
  });

  return null;
}
