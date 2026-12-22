"use client";

/**
 * The hand on the 3D view (CON-421). One rule, the same with a mouse and a finger: a drag looks
 * around, wherever it starts, until a piece is picked up with a tap. The piece picked up shows an
 * outline and follows the next drags; a tap beside it puts it down. Before, any press on the piece
 * in hand moved it, and a wood wall that fills a phone's view left no place to turn the room from.
 */
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { follow, turnSpeed } from "@/lib/camera";
import type { Box } from "@/lib/placement";

/** what was tapped or right-clicked: the piece in hand, another one by its place in the panel's list, or the room */
export type Target = "held" | "room" | number;
export type Hand = {
  /** the piece in hand is picked up: a drag on it moves it */
  moving: boolean;
  onTap: (target: Exclude<Target, "room">) => void;
  /** a tap on anything but a piece */
  onAway: () => void;
  /** a right-click, at this place on the screen */
  onMenu: (target: Target, x: number, y: number) => void;
};

/** px a press may slide and still be a tap; a finger is less steady than a mouse */
const slop = (e: Event) => ((e as PointerEvent).pointerType === "mouse" ? 4 : 10);
const byTouch = (e: Event) => (e as PointerEvent).pointerType === "touch";
/** the clicks a piece has answered: the ones left over are on the room (TapAway) */
const answered = new WeakSet<Event>();

/**
 * A tap, a right-click and the mouse passing over a piece. react-three-fiber calls onClick when a
 * press starts and ends on the same object, however far it slid in between: on a wide piece, a drag
 * to look around ended as a click and picked it. Only a press that stayed in place counts.
 */
export function useTap(target: Exclude<Target, "room">, hand: Hand, onTouch?: (x: number) => void) {
  const gl = useThree((s) => s.gl);
  const over = (on: boolean) => {
    const view = gl.domElement.closest<HTMLElement>(".studio-view");
    if (!view) return;
    // read by the cursor rules in studio.css
    if (on) view.dataset.over = target === "held" ? "held" : "other";
    else delete view.dataset.over;
  };
  const leave = useRef(over);
  useEffect(() => { leave.current = over; });
  // a piece taken away under the pointer never hears it leave
  useEffect(() => () => leave.current(false), []);

  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      answered.add(e.nativeEvent);
      if (e.delta > slop(e.nativeEvent)) return;
      onTouch?.(e.point.x);
      hand.onTap(target);
    },
    onContextMenu: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      answered.add(e.nativeEvent);
      // a long press on a phone also asks for a menu: there the panel is right under the thumb
      if (byTouch(e.nativeEvent) || e.delta > slop(e.nativeEvent)) return;
      hand.onMenu(target, e.nativeEvent.clientX, e.nativeEvent.clientY);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); over(true); },
    onPointerOut: () => over(false),
  };
}

type Drag = { id: number; x0: number; y0: number; hx: number; hy: number; px: number; py: number; moved: boolean; dir: number; last: [number, number]; stop: () => void };

/**
 * Moves the piece that is picked up (`on`), in cm from where it started, while the room holds
 * still. A second finger hands the gesture to the camera: a pinch zooms wherever the fingers land.
 */
export function useWallDrag(on: boolean, start: () => { x: number; y: number }, onPlace: (x: number, y: number, done?: boolean) => void, onSlid?: (dir: number) => void) {
  const get = useThree((s) => s.get);
  const orbit = (free: boolean) => {
    const { controls, camera } = get();
    const c = controls as { enabled: boolean } | null;
    // during the close-up the camera rig holds the view: the orbit stays off
    if (c) c.enabled = free && !camera.userData.held;
  };
  const wall = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  /** where the pointer meets the wall, in metres */
  const onWall = (e: ThreeEvent<PointerEvent>) => e.ray.intersectPlane(wall, new THREE.Vector3());
  const drag = useRef<Drag | null>(null);

  const end = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    d.stop();
    orbit(true);
    if (!d.moved) return;
    onPlace(d.last[0], d.last[1], true);
    onSlid?.(d.dir);
  };
  // the window's listeners outlive the render they were made in: they end the drag with the newest one
  const latest = useRef(end);
  useEffect(() => { latest.current = end; });
  useEffect(() => () => latest.current(), []);

  const down = (e: ThreeEvent<PointerEvent>) => {
    const n = e.nativeEvent;
    // the right button opens the menu (Ctrl + click on a Mac), a second finger belongs to the camera
    if (n.button !== 0 || n.ctrlKey || !n.isPrimary || drag.current) return;
    const hit = onWall(e);
    if (!hit) return;
    e.stopPropagation();
    const held = e.target as unknown as Element;
    held.setPointerCapture(e.pointerId);
    orbit(false);

    const second = (n2: PointerEvent) => {
      const d = drag.current;
      if (!d || n2.pointerId === d.id || n2.pointerType !== "touch") return;
      latest.current();
      // the orbit was off when the first finger came down: tell it where that finger is now, just
      // before it hears of the second, so it sees a pinch (not primary: `down` lets it through)
      get().gl.domElement.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: d.id, pointerType: "touch", clientX: d.px, clientY: d.py }));
    };
    // react-three-fiber does not pass a cancelled touch on: without this the orbit stayed off after one
    const cancel = (n2: PointerEvent) => { if (n2.pointerId === drag.current?.id) latest.current(); };
    window.addEventListener("pointerdown", second, true);
    window.addEventListener("pointercancel", cancel);
    const { x, y } = start();
    drag.current = {
      id: e.pointerId, x0: x, y0: y, hx: hit.x, hy: hit.y, px: n.clientX, py: n.clientY, moved: false, dir: 0, last: [x, y],
      stop: () => {
        window.removeEventListener("pointerdown", second, true);
        window.removeEventListener("pointercancel", cancel);
        try { held.releasePointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      },
    };
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    const n = e.nativeEvent;
    if (!d || e.pointerId !== d.id) return;
    const hit = onWall(e);
    if (!hit) return;
    if (!d.moved) {
      if (Math.hypot(n.clientX - d.px, n.clientY - d.py) <= slop(n)) return;
      // it starts from here, so the piece does not jump by the few px that told a drag from a tap
      d.moved = true;
      d.hx = hit.x; d.hy = hit.y;
    }
    d.px = n.clientX; d.py = n.clientY;
    const dx = hit.x - d.hx, dy = hit.y - d.hy;
    d.dir = Math.sign(dx) || d.dir;
    d.last = [d.x0 + dx * 100, d.y0 + dy * 100];
    onPlace(d.last[0], d.last[1]);
  };

  const up = (e: ThreeEvent<PointerEvent>) => { if (e.pointerId === drag.current?.id) end(); };

  return on ? { onPointerDown: down, onPointerMove: move, onPointerUp: up } : {};
}

/** Taps and right-clicks that no piece answered: they are on the room. */
export function TapAway({ hand }: { hand: Hand }) {
  const gl = useThree((s) => s.gl);
  const latest = useRef(hand);
  useEffect(() => { latest.current = hand; });
  useEffect(() => {
    const el = gl.domElement;
    const from = { x: 0, y: 0 };
    const down = (e: PointerEvent) => { if (e.isPrimary) { from.x = e.clientX; from.y = e.clientY; } };
    // on the window, so the pieces (react-three-fiber listens on the view) have answered first
    const mine = (e: MouseEvent) => e.target === el && !answered.has(e) && Math.hypot(e.clientX - from.x, e.clientY - from.y) <= slop(e);
    const click = (e: MouseEvent) => { if (mine(e)) latest.current.onAway(); };
    const menu = (e: MouseEvent) => {
      // the browser's own menu has nothing for a 3D view
      if (e.target === el) e.preventDefault();
      if (mine(e) && !byTouch(e)) latest.current.onMenu("room", e.clientX, e.clientY);
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("click", click);
    window.addEventListener("contextmenu", menu);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("click", click);
      window.removeEventListener("contextmenu", menu);
    };
  }, [gl]);
  return null;
}

/** Keeps the room's turn even on every screen and close behind the hand at every frame rate (lib/camera.ts). */
export function Steer({ turn }: { turn: number }) {
  const controls = useThree((s) => s.controls) as unknown as THREE.EventDispatcher<{ change: object }> | null;
  /** how much of the glide is still to be drawn, in the exponent of `follow` */
  const left = useRef(0);
  useEffect(() => {
    if (!controls) return;
    const moved = () => { left.current = 3; };
    controls.addEventListener("change", moved);
    return () => controls.removeEventListener("change", moved);
  }, [controls]);
  // before the orbit's own update (-1)
  useFrame(({ controls: orbit, size, invalidate }, dt) => {
    const c = orbit as unknown as { rotateSpeed: number; dampingFactor: number } | null;
    if (!c) return;
    c.rotateSpeed = turnSpeed(size.width, size.height, turn);
    const share = follow(dt);
    c.dampingFactor = share;
    // The view draws on demand, and the orbit asks for the next frame only after a step of 1 mm or
    // more. Two frames close together made a smaller one: the glide stopped short, and its rest came
    // out later, when the hand was moving a piece. So it is drawn on until 5 % of that is left.
    if (left.current <= 0) return;
    left.current += Math.log(1 - share);
    invalidate();
  }, -2);
  return null;
}

/** The outline round the piece that is picked up: a brass line just outside it, `lift` m in front of the wall. */
export function HeldOutline({ b, rot, lift }: { b: Box; rot: number; lift: number }) {
  const w = b.w / 100 + 0.06, h = b.h / 100 + 0.06, line = 0.012;
  const frame = useMemo(() => {
    const parts = [
      new THREE.PlaneGeometry(w + line, line).translate(0, h / 2, 0), new THREE.PlaneGeometry(w + line, line).translate(0, -h / 2, 0),
      new THREE.PlaneGeometry(line, h).translate(-w / 2, 0, 0), new THREE.PlaneGeometry(line, h).translate(w / 2, 0, 0),
    ];
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return merged;
  }, [w, h]);
  useEffect(() => () => frame.dispose(), [frame]);
  return (
    // over the furniture, as the measures are: what is picked up must show whole
    <mesh name="held-outline" geometry={frame} position={[b.x / 100, (b.y + b.h / 2) / 100, lift + 0.02]} rotation-z={(-rot * Math.PI) / 180} renderOrder={9} raycast={() => null}>
      <meshBasicMaterial color="#9a7444" transparent toneMapped={false} depthFunc={THREE.AlwaysDepth} />
    </mesh>
  );
}
