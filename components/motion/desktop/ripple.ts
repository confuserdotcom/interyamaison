import { Mesh, Program, Renderer, Texture, Triangle } from "ogl";

const vertex = /* glsl */ `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position, 0.0, 1.0); }
`;

// A liquid lens: the picture swells softly under the pointer, a fine sine ring
// spreads from it (amplitude 0.012), the motion smears it a little, and the
// channels part by a hair at the edge of the lens.
const fragment = /* glsl */ `
precision highp float;
uniform sampler2D tMap;
uniform vec2 uCover;
uniform vec2 uMouse;
uniform vec2 uVel;
uniform float uAspect;
uniform float uS;
uniform float uTime;
varying vec2 vUv;
vec2 cover(vec2 st) { return (st - 0.5) * uCover + 0.5; }
void main() {
  vec2 uv = vUv;
  vec2 d = uv - uMouse;
  vec2 da = vec2(d.x * uAspect, d.y);
  float r = length(da);
  float lens = smoothstep(0.34, 0.0, r);
  vec2 dir = r > 1e-4 ? vec2(da.x / uAspect, da.y) / r : vec2(0.0);
  float ring = sin(r * 34.0 - uTime * 4.5) * exp(-r * 6.5) * 0.012;
  vec2 off = (dir * ring - d * lens * lens * 0.09 - uVel * lens * 0.6) * uS;
  vec2 st = uv + off;
  st = (st - 0.5) / (1.0 + 0.03 * uS) + 0.5;
  vec2 ca = dir * length(off) * 0.35;
  vec3 c = vec3(
    texture2D(tMap, cover(st + ca)).r,
    texture2D(tMap, cover(st)).g,
    texture2D(tMap, cover(st - ca)).b
  );
  gl_FragColor = vec4(c, 1.0);
}
`;

const DECAY = 600;

/**
 * One WebGL canvas for the page, moved into whichever [data-ripple] box the pointer
 * is over (so it scrolls, clips and stacks with it). It samples the topmost loaded
 * <img> in the box and renders only while hovered plus a 600 ms decay.
 * No WebGL, or a lost context: nothing happens.
 */
export function ripple(): () => void {
  let renderer: Renderer | null = null;
  let program: Program | null = null;
  let mesh: Mesh | null = null;
  let dead = false;
  const textures = new Map<string, Texture>();
  const ready = new WeakSet<Texture>();
  /** a box we could not show yet (no loaded image): not retried on every move */
  let skipped: HTMLElement | null = null;

  let active: HTMLElement | null = null;
  let leftAt = 0, s = 0, sAtLeave = 0, raf = 0, t0 = performance.now();
  let px = -1, py = -1; // last pointer, viewport px
  const mouse = [0.5, 0.5], target = [0.5, 0.5], vel = [0, 0];

  const init = (): boolean => {
    if (renderer) return !dead;
    if (dead) return false;
    try {
      renderer = new Renderer({ dpr: Math.min(2, devicePixelRatio || 1), alpha: false, depth: false, antialias: false });
    } catch { dead = true; return false; }
    const gl = renderer.gl;
    if (!gl) { dead = true; return false; }
    gl.canvas.className = "ripple-canvas";
    gl.canvas.setAttribute("aria-hidden", "true");
    gl.canvas.addEventListener("webglcontextlost", lost);
    program = new Program(gl, {
      vertex, fragment,
      uniforms: {
        tMap: { value: null }, uCover: { value: [1, 1] }, uMouse: { value: mouse }, uVel: { value: vel },
        uAspect: { value: 1 }, uS: { value: 0 }, uTime: { value: 0 },
      },
    });
    mesh = new Mesh(gl, { geometry: new Triangle(gl), program });
    return true;
  };
  const lost = (e: Event) => { e.preventDefault(); dead = true; cancelAnimationFrame(raf); raf = 0; renderer?.gl.canvas.remove(); };

  /** the picture the box shows on hover: its last loaded <img> */
  const pickImage = (box: HTMLElement) => {
    const imgs = Array.from(box.querySelectorAll("img")).filter((i) => i.complete && i.naturalWidth > 0);
    return imgs[imgs.length - 1] ?? null;
  };
  const dropTextures = () => {
    const gl = renderer?.gl;
    if (gl) for (const t of textures.values()) if (t.texture) gl.deleteTexture(t.texture);
    textures.clear();
  };
  /** the texture for an image, or null while it is still loading */
  const textureFor = (img: HTMLImageElement) => {
    const gl = renderer!.gl;
    const src = img.currentSrc || img.src;
    let tex = textures.get(src);
    if (tex) return ready.has(tex) ? tex : null;
    if (textures.size >= 16) dropTextures();
    tex = new Texture(gl, { generateMipmaps: false, minFilter: gl.LINEAR, magFilter: gl.LINEAR });
    textures.set(src, tex);
    if (new URL(src, location.href).origin === location.origin) {
      tex.image = img;
      ready.add(tex);
      return tex;
    }
    // a remote picture needs CORS to be read by WebGL: wait for the copy
    const copy = new Image();
    copy.crossOrigin = "anonymous";
    copy.onload = () => { tex!.image = copy; ready.add(tex!); skipped = null; };
    copy.src = src;
    return null;
  };

  const skip = (box: HTMLElement) => {
    skipped = box;
    // an image in the box finishing its load makes it worth another try
    box.addEventListener("load", () => { if (skipped === box) skipped = null; }, { capture: true, once: true });
  };
  const enter = (box: HTMLElement) => {
    if (!init()) return;
    const img = pickImage(box);
    const r = box.getBoundingClientRect();
    const tex = img && r.width >= 2 && r.height >= 2 ? textureFor(img) : null;
    if (!img || !tex) { skip(box); return; }
    const canvas = renderer!.gl.canvas;
    canvas.classList.remove("is-on");
    box.append(canvas);
    renderer!.setSize(r.width, r.height);
    const ia = img.naturalWidth / img.naturalHeight, ea = r.width / r.height;
    const u = program!.uniforms;
    u.tMap.value = tex;
    u.uCover.value = ia > ea ? [ea / ia, 1] : [1, ia / ea];
    u.uAspect.value = ea;
    active = box;
    leftAt = 0;
    if (s === 0) { pointTo(r); mouse[0] = target[0]; mouse[1] = target[1]; }
    // let the first frame paint before fading the canvas in
    requestAnimationFrame(() => { if (active === box) canvas.classList.add("is-on"); });
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const leave = () => {
    if (!active) return;
    renderer?.gl.canvas.classList.remove("is-on");
    active = null;
    leftAt = performance.now();
    sAtLeave = s;
  };
  const pointTo = (r: DOMRect) => {
    target[0] = (px - r.left) / r.width;
    target[1] = 1 - (py - r.top) / r.height;
  };

  const frame = (now: number) => {
    raf = 0;
    if (dead || !renderer || !program || !mesh) return;
    if (active) {
      s += (1 - s) * 0.06;
      pointTo(active.getBoundingClientRect());
    } else {
      const k = Math.min(1, (now - leftAt) / DECAY);
      s = sAtLeave * (1 - k) * (1 - k);
      if (k >= 1) { s = 0; renderer.gl.canvas.remove(); return; } // idle: stop
    }
    const nx = mouse[0] + (target[0] - mouse[0]) * 0.14, ny = mouse[1] + (target[1] - mouse[1]) * 0.14;
    vel[0] = vel[0] * 0.85 + (nx - mouse[0]) * 0.15 * 6;
    vel[1] = vel[1] * 0.85 + (ny - mouse[1]) * 0.15 * 6;
    mouse[0] = nx; mouse[1] = ny;
    const u = program.uniforms;
    u.uS.value = s;
    u.uTime.value = (now - t0) / 1000;
    renderer.render({ scene: mesh });
    raf = requestAnimationFrame(frame);
  };

  const hit = (el: Element | null) => {
    const box = el?.closest<HTMLElement>("[data-ripple]") ?? null;
    if (box === active || (box && box === skipped)) return;
    skipped = null;
    leave();
    if (box) enter(box);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    px = e.clientX; py = e.clientY;
    hit(e.target instanceof Element ? e.target : null);
  };
  // the page can scroll under a still pointer
  const scroll = () => { if (px >= 0) hit(document.elementFromPoint(px, py)); };
  const out = () => leave();

  addEventListener("pointerover", move, { passive: true });
  addEventListener("pointermove", move, { passive: true });
  addEventListener("scroll", scroll, { passive: true });
  document.documentElement.addEventListener("pointerleave", out);
  t0 = performance.now();

  return () => {
    removeEventListener("pointerover", move);
    removeEventListener("pointermove", move);
    removeEventListener("scroll", scroll);
    document.documentElement.removeEventListener("pointerleave", out);
    cancelAnimationFrame(raf);
    if (renderer) {
      const gl = renderer.gl;
      gl.canvas.removeEventListener("webglcontextlost", lost);
      gl.canvas.remove();
      dropTextures();
      program?.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    textures.clear();
    renderer = null; program = null; mesh = null; active = null;
  };
}
