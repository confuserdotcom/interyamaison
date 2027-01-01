"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { loadPicture } from "./picture";
import { sharePictures, sharing } from "@/lib/sharedPictures";
import { handOver, lightMap } from "./warm";

/**
 * The real finishes: scanned oak and walnut veneer, brushed metal and a
 * photo studio's light, all CC0 (public/materials/LICENSES.md). They are
 * fetched in the background once the room is on screen; until they land the
 * frame keeps its plain colours, and nothing waits for them. Each piece asks
 * only for the finish it wears, with the studio light (CON-355): on a phone
 * line a black frame no longer waits for 700 KB of wood it does not show. The
 * others follow a little later, when the page is idle, so a change of frame
 * still shows its finish at once.
 */
export type Finish = { map?: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture };
export type FinishId = "oak" | "walnut" | "brushed";
export type Real = { studio: THREE.Texture } & Partial<Record<FinishId, Finish>>;

const BASE = "/materials/";
const FINISHES: readonly FinishId[] = ["oak", "walnut", "brushed"];
/** what has arrived, shared by every piece, kept for the visit */
const got: Partial<Real> = {};
const pending = new Map<"studio" | FinishId, Promise<unknown>>();

function loadPart(gl: THREE.WebGLRenderer, id: "studio" | FinishId): Promise<unknown> {
  let p = pending.get(id);
  if (p) return p;
  const aniso = gl.capabilities.getMaxAnisotropy();
  const tex = (name: string, color: boolean, turn: boolean) =>
    loadPicture(`${BASE}${name}.webp`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = Math.min(8, aniso);
      // the veneer scans have their grain running up the picture; the frame's u runs along the moulding
      if (turn) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
      return t;
    });
  const wood = async (id: "oak" | "walnut"): Promise<Finish> => {
    const [map, roughnessMap, normalMap] = await Promise.all([tex(`${id}-color`, true, true), tex(`${id}-rough`, false, true), tex(`${id}-normal`, false, true)]);
    return { map, roughnessMap, normalMap };
  };
  const brushed = async (): Promise<Finish> => {
    const [roughnessMap, normalMap] = await Promise.all([tex("brushed-rough", false, false), tex("brushed-normal", false, false)]);
    return { roughnessMap, normalMap };
  };
  const studio = () => lightMap(gl, `${BASE}studio.hdr`);
  p = (id === "studio" ? studio() : id === "brushed" ? brushed() : wood(id)).then(
    (v) => { (got as Record<string, unknown>)[id] = v; },
    (e) => { pending.delete(id); throw e; },
  );
  pending.set(id, p);
  return p;
}

/** the finishes no piece has asked for yet: fetched once the page has been quiet a while */
let rest: number | null = null;
function loadRest(gl: THREE.WebGLRenderer) {
  if (rest !== null) return;
  rest = window.setTimeout(() => {
    const go = () => { for (const id of FINISHES) loadPart(gl, id).catch(() => { /* asked for again when worn */ }); };
    if (typeof requestIdleCallback === "function") requestIdleCallback(go, { timeout: 5000 }); else go();
  }, 8000);
}

/**
 * The studio light and the finish `need` once they have arrived, else null; whatever else has
 * arrived comes along. Shared by every piece, fetched once a visit.
 */
export function useReal(need: FinishId | null = null): Real | null {
  const gl = useThree((s) => s.gl);
  const [, arrived] = useState(0);
  useEffect(() => {
    let live = true;
    const start = () => {
      Promise.all([loadPart(gl, "studio"), need && loadPart(gl, need)]).then(async () => {
        // only the finish that is worn: the others stay off the graphics card until they are
        const worn = need && got[need];
        if (worn) await handOver(gl, [worn.map, worn.roughnessMap, worn.normalMap], () => live);
        if (live) arrived((n) => n + 1);
        loadRest(gl);
      }, () => { /* the plain colours stay; asked for again next time */ });
    };
    // after the room has drawn, when the page is idle
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      live = false;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number); else clearTimeout(idle as number);
    };
  }, [gl, need]);
  const { studio, oak, walnut, brushed } = got;
  const ready = !!studio && (!need || !!got[need]);
  return useMemo(() => (ready && studio ? { studio, oak, walnut, brushed } : null), [ready, studio, oak, walnut, brushed]);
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
/**
 * Light probes by address: the lite and the full set of a room share one, so a phone that moves up
 * from the lite set (CON-355) neither downloads nor bakes it twice.
 */
const probes = new Map<string, Promise<THREE.Texture | null>>();

function loadProbe(gl: THREE.WebGLRenderer, url: string): Promise<THREE.Texture | null> {
  let p = probes.get(url);
  if (!p) {
    p = lightMap(gl, url).catch(() => { probes.delete(url); return null; });
    probes.set(url, p);
  }
  return p;
}

function loadSet(gl: THREE.WebGLRenderer, url: string, probeUrl: string | null): Promise<RoomSet> {
  const gltf = sharePictures(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)).loadAsync(url);
  const probe = probeUrl ? loadProbe(gl, probeUrl) : Promise.resolve(null);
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

/** a full set that took the place of the lite one already on screen: it comes in at once, no fade */
const refinedFrom = new WeakMap<RoomSet, RoomSet>();
export const refines = (next: RoomSet | null, shown: RoomSet | null) => !!next && !!shown && refinedFrom.get(next) === shown;

/** the GPU memory of a set no longer drawn: its meshes and textures (the shared probe stays) */
function release(s: RoomSet) {
  const seen = new Set<THREE.Material>();
  for (const piece of s.pieces) piece.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== s.probe) v.dispose();
      m.dispose();
    }
  });
}

/**
 * The set at `url`, or null until it lands. `stand`: a set already shown that `url` refines (the
 * lite set, while the full one downloads on a phone, CON-355): it stays on screen meanwhile, the
 * full one takes its place in one frame, and the lite one is let go.
 * `warm` gets the graphics card ready for a set before it is handed out.
 */
export function useRoomSet(url: string | null, probeUrl: string | null, stand: string | null = null, warm: (s: RoomSet, live: () => boolean) => Promise<void> = async () => {}): RoomSet | null {
  const gl = useThree((s) => s.gl);
  const [set, setSet] = useState<{ url: string; set: RoomSet } | null>(null);
  const current = useRef(set);
  useEffect(() => { current.current = set; }, [set]);
  useEffect(() => {
    if (!url) return;
    let live = true;
    let retired: { set: RoomSet; timer: number } | null = null;
    const start = () => {
      let p = sets.get(url);
      if (!p) { p = loadSet(gl, url, probeUrl); sets.set(url, p); }
      p.then(async (s) => {
        if (!live) return;
        await warm(s, () => live).catch(() => { /* drawn cold, as before */ });
        if (!live) return;
        const was = current.current;
        if (stand && stand !== url && was?.url === stand) {
          refinedFrom.set(s, was.set);
          // never served again from the cache; its memory goes once the full set is drawn in its place
          sets.delete(stand);
          retired = { set: was.set, timer: window.setTimeout(() => { release(was.set); retired = null; }, 2000) };
        }
        setSet({ url, set: s });
      }, () => { sets.delete(url); });
    };
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      live = false;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number); else clearTimeout(idle as number);
      // the swap already happened: the lite set goes now, even if the view moves on before the wait is over
      if (retired) { clearTimeout(retired.timer); release(retired.set); }
    };
  }, [gl, url, probeUrl, stand, warm]);
  return set && (set.url === url || (!!stand && set.url === stand)) ? set.set : null;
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
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const tex = (suffix: string, color: boolean) =>
    loadPicture(`${BASE}${id}-${suffix}.webp`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = aniso;
      return t;
    });
  const color = id === "plaster" ? Promise.resolve(undefined) : tex("color", true);
  return Promise.all([color, tex("rough", false), tex("normal", false)]).then(async ([map, roughnessMap, normalMap]) => {
    await handOver(gl, [map, roughnessMap, normalMap]);
    return { map, roughnessMap, normalMap };
  });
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
    const one = (t: THREE.Texture) => { const c = sharing(t); c.repeat.set(rx, ry); return c; };
    return { map: f.map && one(f.map), roughnessMap: one(f.roughnessMap), normalMap: one(f.normalMap) };
  }, [f, rx, ry]);
  useEffect(() => () => { if (out) [out.map, out.roughnessMap, out.normalMap].forEach((t) => t?.dispose()); }, [out]);
  return out;
}
