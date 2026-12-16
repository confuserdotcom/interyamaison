import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { floatGeometry, forTrace, traceBudget } from "./traceMaterial";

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

describe("floatGeometry", () => {
  /** a quantized mesh as the room sets ship it: positions as normalized 16-bit numbers, scaled back by the node */
  function quantized() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Int16Array([32767, 0, -32767, 0, 16384, 0, -32767, -32767, 32767]), 3, true));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array([0, 127, 0, 0, 127, 0, 0, 127, 0]), 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array([0, 65535, 65535, 0, 32768, 32768]), 2, true));
    g.setIndex([0, 1, 2]);
    g.addGroup(0, 3, 0);
    return g;
  }

  it("leaves a geometry that is already plain floats alone", () => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    expect(floatGeometry(g)).toBeNull();
  });

  it("gives plain floats for a quantized geometry, so one such mesh cannot squeeze the whole scene into a 2 m cube", () => {
    const g = quantized();
    const f = floatGeometry(g) as THREE.BufferGeometry;
    for (const name of ["position", "normal", "uv"]) {
      const a = f.getAttribute(name) as THREE.BufferAttribute;
      expect(a.array).toBeInstanceOf(Float32Array);
      expect(a.normalized).toBe(false);
      expect(a.count).toBe(g.getAttribute(name).count);
    }
    expect(f.getAttribute("position").getX(0)).toBeCloseTo(1, 4);
    expect(f.getAttribute("position").getY(1)).toBeCloseTo(0.5, 3);
    expect(f.getAttribute("normal").getY(0)).toBeCloseTo(1, 4);
    expect(f.getAttribute("uv").getY(0)).toBeCloseTo(1, 4);
    expect(f.index?.array).toEqual(g.index?.array);
    expect(f.groups).toEqual(g.groups);
    // the original is untouched: the page puts it back after the photo
    expect(g.getAttribute("position").array).toBeInstanceOf(Int16Array);
  });

  it("unpacks interleaved attributes too", () => {
    const buf = new THREE.InterleavedBuffer(new Float32Array([0, 1, 2, 9, 3, 4, 5, 9, 6, 7, 8, 9]), 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.InterleavedBufferAttribute(buf, 3, 0));
    const f = floatGeometry(g) as THREE.BufferGeometry;
    expect(Array.from(f.getAttribute("position").array)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
