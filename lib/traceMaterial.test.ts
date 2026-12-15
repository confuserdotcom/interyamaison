import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { forTrace, traceBudget } from "./traceMaterial";

describe("forTrace", () => {
  it("keeps a lit material as it is: the path tracer reads it", () => {
    const m = new THREE.MeshStandardMaterial({ color: "#c0a080", roughness: 0.6 });
    expect(forTrace(m)).toBe(m);
    const p = new THREE.MeshPhysicalMaterial({ clearcoat: 1 });
    expect(forTrace(p)).toBe(p);
  });

  it("hides the painted-on light: glows, halos, sun patches, shadow bands", () => {
    expect(forTrace(new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true }))).toBeNull();
    expect(forTrace(new THREE.MeshBasicMaterial({ blending: THREE.MultiplyBlending, transparent: true }))).toBeNull();
    expect(forTrace(new THREE.ShaderMaterial({ blending: THREE.AdditiveBlending, transparent: true }))).toBeNull();
    // a soft shadow drawn on the floor: see-through, never in the depth buffer
    expect(forTrace(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))).toBeNull();
  });

  it("turns the neon's glow shader into a glowing tube, as bright as on screen", () => {
    const s = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color("#ff2a8a") }, uGain: { value: 2.4 } } });
    const t = forTrace(s) as THREE.MeshStandardMaterial;
    expect(t.isMeshStandardMaterial).toBe(true);
    expect(t.emissive.getHexString()).toBe(new THREE.Color("#ff2a8a").getHexString());
    expect(t.emissiveIntensity).toBeCloseTo(2.4);
    expect(t.color.getHex()).toBe(0);
  });

  it("hides any other shader: the path tracer cannot run it", () => {
    expect(forTrace(new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } } }))).toBeNull();
  });

  it("makes the mirror's glass a true mirror: the reflection is traced, not drawn from a texture", () => {
    const glass = new THREE.MeshStandardMaterial({ color: "#e8eef0" });
    Object.defineProperty(glass, "mirror", { value: 1 });
    const t = forTrace(glass) as THREE.MeshStandardMaterial;
    expect(t).not.toBe(glass);
    expect(t.metalness).toBe(1);
    expect(t.roughness).toBe(0);
    expect(t.color.getHexString()).toBe("e8eef0");
  });

  it("keeps an unlit picture unlit: it glows its own colours, as the screen shows them", () => {
    const map = new THREE.Texture();
    const b = new THREE.MeshBasicMaterial({ color: "#ffffff", map });
    const t = forTrace(b) as THREE.MeshStandardMaterial;
    expect(t.color.getHex()).toBe(0);
    expect(t.emissive.getHexString()).toBe("ffffff");
    expect(t.emissiveMap).toBe(map);
    // and its see-through parts stay see-through
    expect(t.map).toBe(map);
  });
});

describe("traceBudget", () => {
  it("gives a phone less time and fewer samples than a computer, within the spec's 10 to 25 s", () => {
    const phone = traceBudget(true), desk = traceBudget(false);
    expect(phone.ms).toBeLessThan(desk.ms);
    expect(phone.samples).toBeLessThan(desk.samples);
    for (const b of [phone, desk]) {
      expect(b.ms).toBeGreaterThanOrEqual(10_000);
      expect(b.ms).toBeLessThanOrEqual(25_000);
    }
  });
});
