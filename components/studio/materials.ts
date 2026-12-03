"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * The real finishes: scanned oak and walnut veneer, brushed metal and a
 * photo studio's light, all CC0 (public/materials/LICENSES.md). They are
 * fetched in the background once the room is on screen; until they land the
 * frame keeps its plain colours, and nothing waits for them.
 */
export type Finish = { map?: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture };
export type Real = { oak: Finish; walnut: Finish; brushed: Finish; studio: THREE.Texture };

const BASE = "/materials/";
let pending: Promise<Real> | null = null;

function load(gl: THREE.WebGLRenderer): Promise<Real> {
  const tl = new THREE.TextureLoader();
  const aniso = gl.capabilities.getMaxAnisotropy();
  const tex = (name: string, color: boolean, turn: boolean) =>
    tl.loadAsync(`${BASE}${name}.webp`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = Math.min(8, aniso);
      // the veneer scans have their grain running up the picture; the frame's u runs along the moulding
      if (turn) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
      return t;
    });
  const wood = async (id: string): Promise<Finish> => {
    const [map, roughnessMap, normalMap] = await Promise.all([tex(`${id}-color`, true, true), tex(`${id}-rough`, false, true), tex(`${id}-normal`, false, true)]);
    return { map, roughnessMap, normalMap };
  };
  const brushed = async (): Promise<Finish> => {
    const [roughnessMap, normalMap] = await Promise.all([tex("brushed-rough", false, false), tex("brushed-normal", false, false)]);
    return { roughnessMap, normalMap };
  };
  const studio = new HDRLoader().loadAsync(`${BASE}studio.hdr`).then((hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
    return env;
  });
  return Promise.all([wood("oak"), wood("walnut"), brushed(), studio]).then(([oak, walnut, b, s]) => ({ oak, walnut, brushed: b, studio: s }));
}

/** The real finishes once they have arrived, else null. Shared by every mirror, fetched once a visit. */
export function useReal(): Real | null {
  const gl = useThree((s) => s.gl);
  const [real, setReal] = useState<Real | null>(null);
  useEffect(() => {
    let live = true;
    const start = () => {
      pending ??= load(gl);
      pending.then((r) => { if (live) setReal(r); }, () => { pending = null; });
    };
    // after the room has drawn, when the page is idle
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      live = false;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number); else clearTimeout(idle as number);
    };
  }, [gl]);
  return real;
}

/**
 * A room's furniture set (lib/roomSet.ts names the file): real models with their light and
 * floor shadows baked in Blender, and the room's light probe for reflections. Fetched when the
 * page is idle, once per file per visit; null until it lands, so the code room stands in.
 */
export type RoomSet = {
  /** the set's top-level pieces (each with its baked floor shadow), taken once at load: mounting them moves them out of the scene */
  pieces: THREE.Object3D[];
  probe: THREE.Texture | null;
};

const sets = new Map<string, Promise<RoomSet>>();

function loadSet(gl: THREE.WebGLRenderer, url: string, probeUrl: string | null): Promise<RoomSet> {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const probe = probeUrl
    ? new HDRLoader().loadAsync(probeUrl).then((hdr) => {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(gl);
        const env = pmrem.fromEquirectangular(hdr).texture;
        hdr.dispose();
        pmrem.dispose();
        return env;
      }, () => null)
    : Promise.resolve(null);
  return Promise.all([gltf, probe]).then(([g, p]) => {
    g.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // each piece brings its own floor shadow, baked: it stays out of the live shadow map (a
      // whole extra pass of draw calls), only catching the sun and the mirror's shadow
      o.castShadow = false;
      o.receiveShadow = !o.name.endsWith("-shadow");
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        // the room's own light probe in the reflections, so brass and glaze show this room
        if (p && m instanceof THREE.MeshStandardMaterial) m.envMap = p;
      }
    });
    return { pieces: [...g.scene.children], probe: p };
  });
}

export function useRoomSet(url: string | null, probeUrl: string | null): RoomSet | null {
  const gl = useThree((s) => s.gl);
  const [set, setSet] = useState<{ url: string; set: RoomSet } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const start = () => {
      let p = sets.get(url);
      if (!p) { p = loadSet(gl, url, probeUrl); sets.set(url, p); }
      p.then((s) => { if (live) setSet({ url, set: s }); }, () => { sets.delete(url); });
    };
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      live = false;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number); else clearTimeout(idle as number);
    };
  }, [gl, url, probeUrl]);
  return set && set.url === url ? set.set : null;
}

/**
 * The room's scanned shell: a floor (oak herringbone, wide oak, terrazzo, travertine, concrete)
 * or the walls' lime plaster, CC0 (public/materials/LICENSES.md). Each scan is fetched when the
 * page is idle, once a visit; until it lands the drawn surface (surfaces.ts) stands in. The
 * plaster scan has no colour map: the wall keeps its paint.
 */
export type ShellScan = "floor-herringbone" | "floor-oak" | "floor-terrazzo" | "floor-travertine" | "floor-concrete" | "plaster" | "cedar";
const scans = new Map<ShellScan, Promise<Finish>>();

function loadScan(gl: THREE.WebGLRenderer, id: ShellScan): Promise<Finish> {
  const tl = new THREE.TextureLoader();
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const tex = (suffix: string, color: boolean) =>
    tl.loadAsync(`${BASE}${id}-${suffix}.webp`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = aniso;
      return t;
    });
  const color = id === "plaster" ? Promise.resolve(undefined) : tex("color", true);
  return Promise.all([color, tex("rough", false), tex("normal", false)]).then(([map, roughnessMap, normalMap]) => ({ map, roughnessMap, normalMap }));
}

/**
 * A shell scan repeated (rx, ry) times across its plane, or null until it has arrived (or when
 * `id` is null: nothing scanned for that surface). The clones share the pixels on the GPU.
 */
export function useShellScan(id: ShellScan | null, rx: number, ry: number): Finish | null {
  const gl = useThree((s) => s.gl);
  const [base, setBase] = useState<{ id: ShellScan; f: Finish } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    const start = () => {
      let p = scans.get(id);
      if (!p) { p = loadScan(gl, id); scans.set(id, p); }
      p.then((f) => { if (live) setBase({ id, f }); }, () => scans.delete(id));
    };
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      live = false;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number); else clearTimeout(idle as number);
    };
  }, [gl, id]);
  const f = base && base.id === id ? base.f : null;
  const out = useMemo(() => {
    if (!f) return null;
    const one = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
    return { map: f.map && one(f.map), roughnessMap: one(f.roughnessMap), normalMap: one(f.normalMap) };
  }, [f, rx, ry]);
  useEffect(() => () => { if (out) [out.map, out.roughnessMap, out.normalMap].forEach((t) => t?.dispose()); }, [out]);
  return out;
}
