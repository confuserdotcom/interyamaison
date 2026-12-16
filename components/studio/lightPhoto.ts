"use client";

import type { RootState } from "@react-three/fiber";
import * as THREE from "three";
import { type Sample, glow, halton, schedule } from "@/lib/photoLights";

/** a mirror in the view (MirrorGlass.tsx adds itself): how to redraw its reflection, as every pass changes the light in it, and what shows it */
export type Glass = { redraw: () => void; mesh: () => THREE.Mesh | null; texture: THREE.Texture; matrix: () => THREE.Matrix4; color: string };
export const reflections = new Set<Glass>();
/** the room's white woodwork: cornice, skirting, window bars */
export const TRIM = "shell-trim";
/** how much light a real mirror gives back */
const MIRROR_GAIN = 0.93;

/**
 * The live glass is a lit material: its reflection is multiplied by the light falling on the glass.
 * With one light at a time that goes wrong (a light that reaches the glass cannot also reach the wall
 * it reflects, so that wall came out black). In the photo the glass only shows its reflection.
 */
function plainGlass(g: Glass) {
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: g.texture }, m: { value: g.matrix() }, c: { value: new THREE.Color(g.color).multiplyScalar(MIRROR_GAIN) } },
    vertexShader: "uniform mat4 m; varying vec4 v; void main() { v = m * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D t; uniform vec3 c; varying vec4 v; void main() { gl_FragColor = vec4(texture2DProj(t, v).rgb * c, 1.0); }",
  });
  return m;
}
/** the soft dark painted under things on the live view; the photo draws the real one instead */
export const PAINTED_SHADOW = "painted-shadow";

export type PhotoBudget = { samples: number; /** stop early after this long, ms */ ms?: number; /** shadow map side, px */ map?: number };
export type PhotoTiming = { samples: number; firstMs: number; passesMs: number; slowestPassMs: number };

/** pairs of drawings for the shine: enough for smooth edges */
const SHINE = 12;

const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

/** resolves once the graphics card has finished what it was given: work never piles up, so the page never freezes */
async function finished(ctx: WebGL2RenderingContext) {
  const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
  ctx.flush();
  if (!sync) return nextFrame();
  for (;;) {
    const s = ctx.clientWaitSync(sync, 0, 0);
    if (s !== ctx.TIMEOUT_EXPIRED) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  ctx.deleteSync(sync);
}

/** Turns the live room into the photo's: one movable light, no painted shadows. Returns how to light a pass and how to undo it all. */
function stage(scene: THREE.Scene, map: number) {
  const undo: (() => void)[] = [];
  const set = <T extends object, K extends keyof T>(o: T, k: K, v: T[K]) => { const was = o[k]; o[k] = v; undo.push(() => { o[k] = was; }); };
  let sun: THREE.DirectionalLight | null = null, fill: THREE.DirectionalLight | null = null, ambient: THREE.AmbientLight | null = null;
  const seen = new Set<THREE.Material>(), glasses = new Set<THREE.Object3D>(), trims: THREE.Mesh[] = [];
  const shine: { m: THREE.MeshStandardMaterial; gloss: number; env: number }[] = [];
  for (const g of reflections) {
    const mesh = g.mesh();
    if (!mesh) continue;
    glasses.add(mesh);
    const m = plainGlass(g);
    set(mesh, "material", m as THREE.Material);
    undo.push(() => m.dispose());
  }
  scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight) { if (o.castShadow) sun = o; else fill = o; return; }
    if (o instanceof THREE.AmbientLight) { ambient = o; return; }
    if (o.name === PAINTED_SHADOW || o.name.endsWith("-shadow")) { set(o, "visible", false); return; }
    if (!(o instanceof THREE.Mesh) || glasses.has(o)) return;
    if (o.name === TRIM) { trims.push(o); set(o, "castShadow", true); }
    for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
      if (m.blending === THREE.MultiplyBlending) set(o, "visible", false);
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      // furniture sets stay out of the live shadow map to save draw calls; here everything solid casts,
      // except the room's own shell, or no light would get in
      if (!m.transparent && !(o.geometry instanceof THREE.PlaneGeometry)) set(o, "castShadow", true);
      if (seen.has(m)) continue;
      seen.add(m);
      const gloss = m.roughness;
      set(m, "roughness", gloss);
      if (!m.envMap && scene.environment) { set(m, "envMap", scene.environment); set(m, "envMapIntensity", scene.environmentIntensity); }
      else set(m, "envMapIntensity", m.envMapIntensity);
      shine.push({ m, gloss, env: m.envMapIntensity });
    }
  });
  if (!sun || !fill || !ambient) { for (const u of undo.reverse()) u(); throw new Error("lights not found"); }
  const s = sun as THREE.DirectionalLight, f = fill as THREE.DirectionalLight, a = ambient as THREE.AmbientLight;

  const box = new THREE.Box3();
  scene.traverse((o) => { if (o instanceof THREE.Mesh && o.receiveShadow && o.geometry instanceof THREE.PlaneGeometry) box.expandByObject(o); });
  const ball = box.getBoundingSphere(new THREE.Sphere());
  const was = { pos: s.position.clone(), target: s.target.position.clone(), color: s.color.clone(), power: s.intensity };
  const sunDir = was.pos.clone().sub(was.target), fillDir = f.position.clone().sub(f.target.position);
  const colors = { sun: s.color.clone().multiplyScalar(s.intensity), fill: f.color.clone().multiplyScalar(f.intensity), ambient: a.color.clone().multiplyScalar(a.intensity) };
  const cam = s.shadow.camera;
  const lens = [cam.left, cam.right, cam.top, cam.bottom, cam.near, cam.far] as const;
  const size = s.shadow.mapSize.clone();
  undo.push(() => {
    s.position.copy(was.pos); s.target.position.copy(was.target); s.target.updateMatrixWorld(); s.color.copy(was.color);
    [cam.left, cam.right, cam.top, cam.bottom, cam.near, cam.far] = lens; cam.updateProjectionMatrix();
    s.shadow.mapSize.copy(size); s.shadow.map?.dispose(); s.shadow.map = null;
    s.shadow.needsUpdate = true;
  });
  set(s, "intensity", 1); set(f, "intensity", 0); set(a, "intensity", 0);
  set(s.shadow, "intensity", 1); set(s.shadow, "radius", 3);
  s.shadow.mapSize.set(map, map); s.shadow.map?.dispose(); s.shadow.map = null;
  const R = ball.radius;
  cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 0.01; cam.far = 2 * R + 0.1; cam.updateProjectionMatrix();

  const env = scene.environmentIntensity;
  /**
   * How things shine in a pass. "lit": matt, seen by the moving light only (each light would leave its
   * own highlight on anything glossy). "gloss" and "matt": no light but the room's reflections, with
   * the real gloss and without it. Their difference is the shine alone, added on top of the lit passes.
   */
  const look = (as: "lit" | "gloss" | "matt") => {
    // three.js holds roughness x its map at 1: 20 is matt whatever the map says
    for (const { m, gloss, env } of shine) { m.roughness = as === "gloss" ? gloss : 20; m.envMapIntensity = as === "lit" ? 0 : env; }
    if (as !== "lit") s.color.setRGB(0, 0, 0);
  };
  const light = ({ kind, dir, weight }: Sample) => {
    s.target.position.copy(ball.center); s.target.updateMatrixWorld();
    s.position.set(...dir).multiplyScalar(R).add(ball.center); s.updateMatrixWorld();
    if (kind === "dome") {
      // all the light a direction stands for: 4 pi of the sphere for the glow, the ambient spread evenly over it
      const g = glow(dir);
      s.color.setRGB(g[0], g[1], g[2]).multiplyScalar(4 * Math.PI * env);
      s.color.r += 4 * colors.ambient.r; s.color.g += 4 * colors.ambient.g; s.color.b += 4 * colors.ambient.b;
    } else s.color.copy(colors[kind]);
    s.color.multiplyScalar(weight);
    // the room's glow comes through the walls, so the woodwork far behind must not streak the wall in front
    for (const t of trims) t.castShadow = kind === "sun";
    s.shadow.needsUpdate = true;
  };
  return { light, look, sunDir, fillDir, sunUp: was.power > 0.02, undo: () => { for (const u of undo.reverse()) u(); } };
}

/**
 * The many-light photo: draws the view once per light (lib/photoLights.ts), adding each drawing to a
 * float texture, one per turn of the page. Returns linear light for the export's post chain.
 * The caller must have stopped the view's own drawing: the room is changed until this ends.
 */
export async function lightPhoto(state: RootState, width: number, height: number, budget: PhotoBudget) {
  const { gl, scene } = state;
  const camera = state.camera as THREE.PerspectiveCamera;
  const ctx = gl.getContext() as WebGL2RenderingContext;
  const type = gl.extensions.has("EXT_float_blend") && gl.extensions.has("EXT_color_buffer_float") ? THREE.FloatType : THREE.HalfFloatType;
  const shot = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
  const total = new THREE.WebGLRenderTarget(width, height, { type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const none = new THREE.WebGLRenderTarget(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: shot.texture }, k: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D t; uniform float k; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(t, v).rgb * k, 1.0); }",
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const sheet = new THREE.Scene().add(quad), flat = new THREE.Camera();
  // looks away from the room: drawing with it draws nothing but the shadow map
  const away = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02);
  away.position.set(0, 500, 0); away.updateMatrixWorld();
  const dispose = () => { total.dispose(); };
  const st = stage(scene, budget.map ?? 2048);
  const auto = gl.autoClear, live = gl.shadowMap.autoUpdate;
  try {
    const sum = schedule(budget.samples, st.sunUp ? st.sunDir.toArray() : null, st.fillDir.toArray());
    gl.setRenderTarget(total); gl.setClearColor(0, 0); gl.clear();
    const t0 = performance.now();
    let first = 0, slowest = 0;
    // the lit passes, then pairs of shine passes: + with the gloss, - without, each pair nudged alike
    const passes = sum.length + 2 * SHINE;
    for (let i = 0; i < passes; i++) {
      const t = performance.now();
      const lit = i < sum.length, pair = (i - sum.length) >> 1, plus = (i - sum.length) % 2 === 0;
      const nudge = lit ? i : pair;
      if (lit) { if (i === 0) st.look("lit"); st.light(sum[i]); } else st.look(plus ? "gloss" : "matt");
      camera.setViewOffset(width, height, halton(nudge, 2) - 0.5, halton(nudge, 3) - 0.5, width, height);
      gl.autoClear = true;
      gl.shadowMap.autoUpdate = true;
      gl.setRenderTarget(none); gl.render(scene, away);
      for (const g of reflections) g.redraw();
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(shot); gl.render(scene, camera);
      gl.autoClear = false;
      mat.uniforms.k.value = lit ? 1 / sum.length : (plus ? 1 : -1) / SHINE;
      gl.setRenderTarget(total); gl.render(sheet, flat);
      gl.setRenderTarget(null);
      await finished(ctx);
      if (ctx.isContextLost()) throw new Error("context lost");
      const took = performance.now() - t;
      if (i === 0) first = took; else slowest = Math.max(slowest, took);
      if (i % 4 === 3) await nextFrame();
    }
    const timing: PhotoTiming = { samples: sum.length, firstMs: Math.round(first), passesMs: Math.round(performance.now() - t0), slowestPassMs: Math.round(slowest) };
    return { texture: total.texture, timing, dispose };
  } catch (e) {
    dispose();
    throw e;
  } finally {
    gl.autoClear = auto; gl.shadowMap.autoUpdate = live;
    gl.setRenderTarget(null);
    camera.clearViewOffset();
    st.undo();
    shot.dispose(); none.dispose(); mat.dispose(); quad.geometry.dispose();
  }
}
