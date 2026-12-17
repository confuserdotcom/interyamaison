"use client";

// The outside wall a sign for outdoor use can be seen on (CON-267): a rendered façade with a stone
// plinth, a shop door, a lit window, a lantern and the pavement, at the hour the view is set to.
// Drawn in code, no file to load: the room-set budget does not move.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Daylight } from "@/lib/daylight";
import { Plaster, type V3, boxes, useSurface } from "./rooms";

/** the façade's size, in metres: wider and taller than any room, so the view never sees its edge */
const FW = 14, FH = 7, PAVE = 12;

/** the sky behind the camera's view, darkening with the hour: what the scene's background shows */
export function facadeSky(day: Daylight) {
  return new THREE.Color(day.sky).lerp(new THREE.Color("#1d2233"), 0.25 * day.night).getStyle();
}

/** half: half the sign's width in metres; x: where its middle is. The door and the window keep clear of it. */
export function Facade({ day, half, x = 0 }: { day: Daylight; half: number; x?: number }) {
  const pave = useSurface("concrete", FW, PAVE, 0.6);
  const door = x - half - 0.95, win = x + half + 1.25;
  // the stone plinth, the cornice, the door's frame and the window's frame: one draw
  const stone = useMemo(() => boxes([
    [[0, 0.3, 0.03], [FW, 0.6, 0.06]],
    [[0, 3.55, 0.06], [FW, 0.14, 0.12]],
    // the frames are thin slabs behind the door and the glass, a border round each
    [[door, 1.2, 0.012], [1.36, 2.5, 0.024]],
    [[win, 1.45, 0.012], [2.06, 1.86, 0.024]],
  ] as [V3, V3][]), [door, win]);
  useEffect(() => () => stone.dispose(), [stone]);
  // the shop behind the window and the lantern come on with the lamps
  const lit = day.lamps;
  return (
    <group>
      {/* outside, the light comes from the whole sky: cool at dusk, from above, against the warm lamps */}
      <hemisphereLight args={["#9fb4d8", "#5a5048", 0.25 + 0.55 * day.lamps * (1 - 0.5 * day.night)]} />
      <Plaster w={FW} h={FH} color="#d6c5a8" at={[0, FH / 2, 0]} />
      <mesh geometry={stone} castShadow receiveShadow>
        <meshStandardMaterial color="#a39581" roughness={0.9} />
      </mesh>
      {/* the door: dark cedar, a brass handle */}
      <mesh position={[door, 1.15, 0.05]}>
        <boxGeometry args={[1.1, 2.3, 0.06]} />
        <meshStandardMaterial color="#3b2a1e" roughness={0.6} />
      </mesh>
      <mesh position={[door + 0.4, 1.1, 0.1]}>
        <boxGeometry args={[0.04, 0.22, 0.04]} />
        <meshStandardMaterial color="#b89155" metalness={0.8} roughness={0.35} />
      </mesh>
      {/* the shop window: glass with a warm room behind it once the lamps are on */}
      <mesh position={[win, 1.45, 0.07]}>
        <planeGeometry args={[1.8, 1.6]} />
        <meshStandardMaterial color="#1d1b19" roughness={0.08} metalness={0.3} emissive="#e8974f" emissiveIntensity={0.04 + 0.26 * lit} />
      </mesh>
      {/* the lantern by the door, and its light on the wall and the pavement */}
      <group position={[door + 0.95, 2.55, 0.14]}>
        <mesh>
          <boxGeometry args={[0.16, 0.26, 0.16]} />
          <meshStandardMaterial color="#2a2622" emissive="#ffc683" emissiveIntensity={0.1 + 2.2 * lit} roughness={0.5} />
        </mesh>
        {lit > 0.05 && <pointLight color="#ffc27a" intensity={2.4 * lit} distance={5} decay={2} position={[0, -0.1, 0.25]} />}
      </group>
      <mesh position={[0, 0, PAVE / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FW, PAVE]} />
        <meshStandardMaterial {...pave} color="#9a948b" roughness={1} />
      </mesh>
    </group>
  );
}
