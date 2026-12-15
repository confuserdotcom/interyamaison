import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { posed } from "./scenePose";

function room() {
  const scene = new THREE.Scene();
  const chair = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  chair.castShadow = true;
  const group = new THREE.Group();
  group.add(chair);
  scene.add(group);
  return { scene, group, chair };
}

describe("posed: has anything in the scene moved since the last frame", () => {
  it("says yes the first time, then no while nothing moves", () => {
    const { scene } = room();
    const last: number[] = [];
    expect(posed(scene, last)).toBe(true);
    expect(posed(scene, last)).toBe(false);
    expect(posed(scene, last)).toBe(false);
  });

  it("sees a move, a turn and a resize, of an object or of its parent", () => {
    const { scene, group, chair } = room();
    const last: number[] = [];
    posed(scene, last);
    chair.position.x = 0.4;
    expect(posed(scene, last)).toBe(true);
    group.rotation.y = 0.2;
    group.updateMatrix();
    expect(posed(scene, last)).toBe(true);
    chair.scale.setScalar(2);
    expect(posed(scene, last)).toBe(true);
    expect(posed(scene, last)).toBe(false);
  });

  it("sees an object shown, hidden, added, removed, or given a new shape", () => {
    const { scene, chair } = room();
    const last: number[] = [];
    posed(scene, last);
    chair.visible = false;
    expect(posed(scene, last)).toBe(true);
    chair.visible = true;
    posed(scene, last);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2));
    scene.add(lamp);
    expect(posed(scene, last)).toBe(true);
    scene.remove(lamp);
    expect(posed(scene, last)).toBe(true);
    chair.geometry = new THREE.BoxGeometry(2, 1, 1);
    expect(posed(scene, last)).toBe(true);
    chair.castShadow = false;
    expect(posed(scene, last)).toBe(true);
  });

  it("sees a shadow caster hidden with its parent, but not a mesh that casts none (the glass, hidden for its own reflection pass)", () => {
    const { scene, group } = room();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    scene.add(glass);
    const last: number[] = [];
    posed(scene, last);
    glass.visible = false;
    expect(posed(scene, last)).toBe(false);
    glass.visible = true;
    expect(posed(scene, last)).toBe(false);
    group.visible = false;
    expect(posed(scene, last)).toBe(true);
  });

  it("sees an object swapped for another one in the same place (a light rebuilt with a bigger shadow map)", () => {
    const scene = new THREE.Scene();
    const a = new THREE.DirectionalLight();
    scene.add(a);
    const last: number[] = [];
    posed(scene, last);
    scene.remove(a);
    scene.add(new THREE.DirectionalLight());
    expect(posed(scene, last)).toBe(true);
  });

  it("ignores what is left out: the camera turning round the room is not a change", () => {
    const { scene } = room();
    const camera = new THREE.PerspectiveCamera();
    scene.add(camera);
    const last: number[] = [];
    posed(scene, last, camera);
    camera.position.set(1, 2, 3);
    camera.lookAt(0, 0, 0);
    expect(posed(scene, last, camera)).toBe(false);
  });
});
