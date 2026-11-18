"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLY, type Shot, ease } from "@/lib/closeup";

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
  }, [on, get]);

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
