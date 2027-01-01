import type { Camera, Material, Object3D, Scene, Texture, WebGLRenderer } from "three";
import * as THREE from "three";
import { drawnInSoftware, readDevice } from "@/lib/deviceTier";
import { decodeHdr } from "@/lib/hdr";

/**
 * Getting the graphics card ready before something is drawn for the first time.
 *
 * A material's program is built by the card, off the page's own thread and several at once. Drawn
 * without warning, each one is asked for and waited for in turn, and the page stands still for the
 * whole queue. Here they are all asked for together; the page goes on until the card says it is
 * done; then the answers, which would each cost a wait too, are collected a few at a time.
 */

/** ms of the page's time one slice of work may take */
const SLICE = 5;
/** ms: a card that never says it is ready holds nothing back for longer */
const LONGEST = 1000;
const pause = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));
/** lets the page do what waits, then goes on. Not a timer: the browser holds back a timer that follows others by 4 ms each time */
export const breath = () => new Promise<void>((go) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); go(); };
  port2.postMessage(0);
});

/**
 * Without a graphics card the processor builds the programs, and nothing is gained by asking early:
 * measured there, the first picture came at 13 s instead of 7. Such a machine draws straight away.
 */
const soft = new WeakMap<WebGLRenderer, boolean>();
function inSoftware(gl: WebGLRenderer) {
  let is = soft.get(gl);
  if (is === undefined) soft.set(gl, is = drawnInSoftware(readDevice(gl.getContext()).gpu));
  return is;
}

type Program = { isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown };
type Props = { programs?: Map<string, Program> };

/** where a room is drawn: programs differ between a picture kept for later (the reflection, the finishing effects) and the screen itself */
let paper: THREE.WebGLRenderTarget | null = null;

/** how a mesh's shape bears on its program: what each point carries, and whether shadows fall on it */
const kindOf = (o: THREE.Mesh) => `${Object.keys(o.geometry.attributes)}|${o.receiveShadow}|${(o as unknown as THREE.InstancedMesh).isInstancedMesh ?? false}`;

/**
 * Asks for the programs of what `what` holds, as the scene lights it, without waiting for them.
 * Asking takes the page's time too, so it is done a few at a time. `screen`: some of it is drawn
 * straight to the screen.
 */
async function ask(gl: WebGLRenderer, what: Object3D[], scene: Scene, camera: Camera, screen: boolean, live: () => boolean) {
  // one mesh for each material and shape: the others would only ask again
  const once = new Map<Material, Set<string>>(), meshes: Object3D[] = [];
  for (const top of what) top.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m || !(o as THREE.Mesh).geometry) return;
    let fresh = false;
    for (const x of Array.isArray(m) ? m : [m]) {
      const kinds = once.get(x) ?? new Set<string>(), k = kindOf(o as THREE.Mesh);
      if (!kinds.has(k)) { kinds.add(k); once.set(x, kinds); fresh = true; }
    }
    if (fresh) meshes.push(o);
  });
  // compile() walks the whole scene for its lights each time: they are found once
  const lights: Object3D[] = [];
  scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) lights.push(o); });
  const onlyLights = (f: (o: Object3D) => void) => lights.forEach(f);
  let since = performance.now();
  for (const o of meshes) {
    if (performance.now() - since > SLICE) { await breath(); since = performance.now(); }
    if (!live()) return;
    // the mesh alone, not what hangs under it
    const alone = { traverse: (f: (o: Object3D) => void) => f(o), traverseVisible: () => {} } as unknown as Object3D;
    const was = gl.getRenderTarget(), walk = scene.traverseVisible;
    scene.traverseVisible = onlyLights;
    gl.setRenderTarget(paper ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
    gl.compile(alone, camera, scene);
    if (screen) { gl.setRenderTarget(null); gl.compile(alone, camera, scene); }
    gl.setRenderTarget(was);
    scene.traverseVisible = walk;
  }
}

function materialsIn(o: Object3D): Set<Material> {
  const all = new Set<Material>();
  o.traverse((c) => { const m = (c as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) all.add(x); });
  return all;
}

/** resolves once the card has done all it was asked so far and every program is built, its answers collected */
async function settled(gl: WebGLRenderer, materials: Iterable<Material>, live: () => boolean) {
  const until = performance.now() + LONGEST, ctx = gl.getContext() as WebGL2RenderingContext;
  const done = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
  ctx.flush();
  const programs = new Set<Program>();
  for (const m of materials) for (const p of (gl.properties.get(m) as Props).programs?.values() ?? []) programs.add(p);
  const open = () => (done && ctx.getSyncParameter(done, ctx.SYNC_STATUS) !== ctx.SIGNALED) || [...programs].some((p) => !p.isReady());
  while (live() && performance.now() < until && open()) await pause(4);
  if (done) ctx.deleteSync(done);
  let since = performance.now();
  for (const p of programs) {
    if (performance.now() - since > SLICE) { await breath(); since = performance.now(); }
    if (!live()) return;
    p.getUniforms(); p.getAttributes();
  }
}

/** hands pictures to the card a few at a time, letting the page breathe in between, so none is left for the frame that draws them */
export async function handOver(gl: WebGLRenderer, pictures: Iterable<Texture | undefined>, live = () => true) {
  let since = performance.now();
  for (const t of pictures) {
    if (!t) continue;
    if (performance.now() - since > SLICE) { await breath(); since = performance.now(); }
    if (!live()) return;
    gl.initTexture(t);
  }
}

/** the pictures a set of materials wears, each once */
export function picturesOf(materials: Iterable<Material>): Texture[] {
  const all = new Set<Texture>();
  for (const m of materials) for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image && !v.isRenderTargetTexture) all.add(v);
  return [...all];
}

/**
 * Everything in a scene that has not been drawn yet. Not the finishing effects: they settle what
 * their programs are only as they are first drawn, so building them ahead was measured to build
 * nine for nothing and to bring the first picture later.
 */
export async function warmScene(gl: WebGLRenderer, scene: Scene, camera: Camera, screen: boolean, live: () => boolean) {
  if (inSoftware(gl)) return;
  await ask(gl, [scene], scene, camera, screen, live);
  await settled(gl, materialsIn(scene), live);
}

/**
 * Pieces about to join the scene. `states` puts their materials in each state they will be drawn
 * in (fading, then as loaded), as each needs a program of its own.
 */
export async function warmPieces(gl: WebGLRenderer, scene: Scene, camera: Camera, pieces: Object3D[], materials: Material[], screen: boolean, states: (() => void)[], live: () => boolean) {
  if (inSoftware(gl)) return;
  for (const state of states) { state(); await ask(gl, pieces, scene, camera, screen, live); }
  await handOver(gl, picturesOf(materials), live);
  await settled(gl, materials, live);
}

/**
 * A photo of light, all round, as the reflections use it. One converter for them all: each new one
 * builds its three programs again. Let go once the visit's photos are in.
 */
let converter: { gl: WebGLRenderer; make: THREE.PMREMGenerator; timer: number } | null = null;
export async function lightMap(gl: WebGLRenderer, url: string): Promise<Texture> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const { data, width, height } = decodeHdr(new Uint8Array(await r.arrayBuffer()));
  const hdr = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  hdr.colorSpace = THREE.LinearSRGBColorSpace;
  hdr.minFilter = hdr.magFilter = THREE.LinearFilter;
  hdr.flipY = true;
  hdr.needsUpdate = true;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  if (converter) clearTimeout(converter.timer);
  if (converter?.gl !== gl) { converter?.make.dispose(); converter = { gl, make: new THREE.PMREMGenerator(gl), timer: 0 }; }
  const env = converter.make.fromEquirectangular(hdr).texture;
  hdr.dispose();
  converter.timer = window.setTimeout(() => { converter?.make.dispose(); converter = null; }, 20_000);
  return env;
}
