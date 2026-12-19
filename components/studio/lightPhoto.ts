"use client";

import type { RootState } from "@react-three/fiber";
import * as THREE from "three";
import { GAIN, STRAIGHT_LIGHT } from "./addedLight";
import { type Sample, glow, halton, samplesFor, schedule } from "@/lib/photoLights";

/** a mirror in the view (MirrorGlass.tsx adds itself): how to redraw its reflection, as every pass changes the light in it, and what shows it */
export type Glass = { redraw: (into: THREE.WebGLRenderTarget) => void; mesh: () => THREE.Mesh | null; matrix: () => THREE.Matrix4; color: string };
export const reflections = new Set<Glass>();
/** the room's white woodwork: cornice, skirting, window bars */
export const TRIM = "shell-trim";
/** a rail that carries lit lamps: their light, which the photo leaves out, would wash its shadow off the wall */
export const LAMP_RAIL = "lamp-rail";
/** how much light a real mirror gives back */
const MIRROR_GAIN = 0.93;

/**
 * The live glass is a lit material: its reflection is multiplied by the light falling on the glass.
 * With one light at a time that goes wrong (a light that reaches the glass cannot also reach the wall
 * it reflects, so that wall came out black). In the photo the glass only shows its reflection.
 */
function plainGlass(g: Glass, texture: THREE.Texture) {
  return new THREE.ShaderMaterial({
    // the glass also stops light on its way to the wall behind it
    side: THREE.FrontSide, shadowSide: THREE.DoubleSide,
    uniforms: { t: { value: texture }, m: { value: g.matrix() }, c: { value: new THREE.Color(g.color).multiplyScalar(MIRROR_GAIN) } },
    vertexShader: "uniform mat4 m; varying vec4 v; void main() { v = m * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D t; uniform vec3 c; varying vec4 v; void main() { gl_FragColor = vec4(texture2DProj(t, v).rgb * c, 1.0); }",
  });
}
/** the soft dark painted under things on the live view; the photo draws the real one instead */
export const PAINTED_SHADOW = "painted-shadow";

export type PhotoTiming = { samples: number; passMs: number; totalMs: number; slowestPassMs: number };

/** shadow map side, px */
const MAP = 2048;
/** drawings made first to see how fast this device is; they are not in the picture */
const TRIES = 4;

/** pairs of drawings for the shine: enough for smooth edges */
const SHINE = 12;

/** a device slower than this per drawing gets the plain export: the photo would take longer than anyone waits, ms */
const TOO_SLOW = 250;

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
  const redraws: (() => void)[] = [];
  const shine: { m: THREE.MeshStandardMaterial; gloss: number; env: number }[] = [];
  for (const g of reflections) {
    const mesh = g.mesh();
    if (!mesh) continue;
    glasses.add(mesh);
    // its own reflection, sharper than the live one; a row of mirrors shares the memory
    const side = reflections.size > 1 ? 1024 : 2048;
    const into = new THREE.WebGLRenderTarget(side, side, { type: THREE.HalfFloatType });
    const m = plainGlass(g, into.texture);
    set(mesh, "material", m as THREE.Material);
    set(mesh, "castShadow", true);
    undo.push(() => { m.dispose(); into.dispose(); });
    redraws.push(() => g.redraw(into));
  }
  scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight) { if (o.castShadow) sun = o; else fill = o; return; }
    if (o instanceof THREE.AmbientLight) { ambient = o; return; }
    if (o.name === PAINTED_SHADOW || o.name.endsWith("-shadow")) { set(o, "visible", false); return; }
    if (!(o instanceof THREE.Mesh) || glasses.has(o)) return;
    const rail = o.name === LAMP_RAIL;
    if (rail) set(o, "castShadow", false);
    if (o.name === TRIM) { trims.push(o); set(o, "castShadow", true); }
    for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
      if (m.blending === THREE.MultiplyBlending) set(o, "visible", false);
      // on a weak device LED and neon light is mixed for the screen; the photo adds light up before its tone curve
      if (m.name === STRAIGHT_LIGHT && m instanceof THREE.MeshBasicMaterial) {
        set(m, "blending", THREE.AdditiveBlending as THREE.Blending);
        set(m, "color", m.color.clone().multiplyScalar(1 / GAIN));
      }
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      // furniture sets stay out of the live shadow map to save draw calls; here everything solid casts,
      // except the room's own shell, or no light would get in
      if (!rail && !m.transparent && !(o.geometry instanceof THREE.PlaneGeometry)) set(o, "castShadow", true);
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

  const env = scene.environmentIntensity, center = ball.center.clone();
  /**
   * How things shine in a pass. "lit": matt, seen by the moving light only (each light would leave its
   * own highlight on anything glossy). "gloss" and "matt": the sun and the room's reflections, with
   * the real gloss and without it. Their difference is the shine alone, added on top of the lit passes.
   */
  const look = (as: "lit" | "gloss" | "matt") => {
    // three.js holds roughness x its map at 1: 20 is matt whatever the map says
    for (const { m, gloss, env } of shine) { m.roughness = as === "gloss" ? gloss : 20; m.envMapIntensity = as === "lit" ? 0 : env; }
  };
  const light = ({ kind, dir, weight }: Sample, turn: number) => {
    // moved sideways a little each time, or the shadow map's own grid shows as fine lines
    ball.center.y += ((halton(turn, 2) - 0.5) * 8 * R) / map; ball.center.x += ((halton(turn, 3) - 0.5) * 8 * R) / map;
    s.target.position.copy(ball.center); s.target.updateMatrixWorld();
    s.position.set(...dir).multiplyScalar(R).add(ball.center); s.updateMatrixWorld();
    ball.center.copy(center);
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
  return { light, look, redraws, sunDir, fillDir, sunUp: was.power > 0.02, undo: () => { for (const u of undo.reverse()) u(); } };
}

const count = (scene: THREE.Scene) => { let n = 0; scene.traverse(() => { n++; }); return n; };

/**
 * The many-light photo: draws the view once per light (lib/photoLights.ts), adding each drawing to a
 * float texture, one per turn of the page. Returns linear light for the export's post chain.
 * The caller must have stopped the view's own drawing: the room is changed until this ends.
 */
export async function lightPhoto(state: RootState, width: number, height: number) {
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
  const st = stage(scene, MAP);
  const auto = gl.autoClear, live = gl.shadowMap.autoUpdate, clear = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
  try {
    const sun = st.sunUp ? st.sunDir.toArray() : null, fill = st.fillDir.toArray();
    const size = state.size, things = count(scene);
    let slowest = 0;
    /** one drawing, added to the total `k` times over; waits until the graphics card is done with it. Into `glance`: drawn small, added to nothing */
    const pass = async (light: Sample, as: "lit" | "gloss" | "matt", nudge: number, k: number, into = shot) => {
      const t = performance.now();
      st.look(as);
      st.light(light, nudge);
      camera.setViewOffset(width, height, halton(nudge, 2) - 0.5, halton(nudge, 3) - 0.5, width, height);
      gl.autoClear = true;
      gl.shadowMap.autoUpdate = true;
      gl.setRenderTarget(none); gl.render(scene, away);
      for (const redraw of st.redraws) redraw();
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(into); gl.render(scene, camera);
      if (into === shot) {
        gl.autoClear = false;
        mat.uniforms.k.value = k;
        gl.setRenderTarget(total); gl.render(sheet, flat);
      }
      gl.setRenderTarget(null);
      await finished(ctx);
      if (ctx.isContextLost()) throw new Error("context lost");
      const took = performance.now() - t;
      slowest = Math.max(slowest, took);
      return took;
    };
    const t0 = performance.now();
    const trial = schedule(TRIES, sun, fill);
    // the first drawing also pays for what the card has to prepare: it does not count
    // (unless it took so long that no later one could be quick enough: do not keep anyone waiting to find out)
    const slow = (ms: number) => { throw new Error(`too slow for the photo: ${Math.round(ms)} ms a drawing`); };
    // a glance first, at a sixteenth of the pixels: where the card is drawn in software, one full-size
    // drawing holds the page for a minute before anything could be measured (CON-281). Too slow for a
    // whole drawing at this size is too slow at any size. The first glance pays for the preparation.
    const glance = new THREE.WebGLRenderTarget(Math.max(1, Math.round(width / 4)), Math.max(1, Math.round(height / 4)), { type: THREE.HalfFloatType });
    try {
      const warm = await pass(trial[0], "lit", 0, 0, glance);
      if (warm > 20 * TOO_SLOW) slow(warm);
      const quick = await pass(trial[1], "lit", 0, 0, glance);
      if (quick > TOO_SLOW) slow(quick);
    } finally {
      glance.dispose();
    }
    const first = await pass(trial[0], "lit", 0, 0);
    if (first > 20 * TOO_SLOW) slow(first);
    let passMs = 0;
    for (const s of trial.slice(1)) {
      const ms = await pass(s, "lit", 0, 0);
      if (ms > TRIES * TOO_SLOW) slow(ms);
      passMs += ms / (TRIES - 1);
    }
    if (passMs > TOO_SLOW) slow(passMs);
    await nextFrame();

    const lights = schedule(samplesFor(passMs), sun, fill);
    const black: Sample = { kind: "sun", dir: fill, weight: 0 };
    const shineLights = sun ? schedule(4 * SHINE, sun, fill).filter((s) => s.kind === "sun").map((s) => ({ ...s, weight: 1 })) : [];
    gl.setRenderTarget(total); gl.setClearColor(0, 0); gl.clear(); gl.setRenderTarget(null);
    slowest = 0;
    for (let i = 0; i < lights.length + SHINE; i++) {
      const j = i - lights.length;
      if (j < 0) await pass(lights[i], "lit", i, 1 / lights.length);
      else {
        // the shine: with the gloss, less without it, both nudged and lit alike
        const s = shineLights[j] ?? black;
        await pass(s, "gloss", j, 1 / SHINE);
        await pass(s, "matt", j, -1 / SHINE);
      }
      if (i % 4 === 3) {
        await nextFrame();
        // a window resized, or furniture that arrived meanwhile: half the drawings would show another room
        if (state.get().size !== size || count(scene) !== things) throw new Error("the view changed");
      }
    }
    const timing: PhotoTiming = { samples: lights.length, passMs: Math.round(passMs), totalMs: Math.round(performance.now() - t0), slowestPassMs: Math.round(slowest) };
    return { texture: total.texture, timing, dispose };
  } catch (e) {
    dispose();
    throw e;
  } finally {
    gl.autoClear = auto; gl.shadowMap.autoUpdate = live; gl.setClearColor(clear, alpha);
    gl.setRenderTarget(null);
    camera.clearViewOffset();
    st.undo();
    shot.dispose(); none.dispose(); mat.dispose(); quad.geometry.dispose();
  }
}
