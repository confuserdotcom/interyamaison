// The catalogue film's scene (CON-368), « La rotonde », bundled by scripts/opening/render.mjs and drawn
// frame by frame in a headless Chrome. A plaster rotunda with twelve arched niches turns slowly, like
// the showroom's arch. Each niche holds a piece of the catalogue: a back-lit mirror, a neon, oak slats,
// one of the atelier's own paintings, a sun mirror, a tall arch mirror. As a niche turns to face the
// camera, its piece slides out of the wall and lights up, and the arch mirror opens like an exploded
// view (its brass frame lifts off the glass); turning away, it sinks back and dims.
//
// Seamless loop: six pieces, each twice, so the rotunda looks the same after half a turn, and every
// motion depends only on where a niche stands. The film turns it half a turn. Seeded: the same film
// every run.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { type Pt, arch, blob, sun } from "../../lib/sketch";

type Look = { w: number; h: number; tall: boolean; art: string[] };
declare global { interface Window { setup: (l: Look) => Promise<void>; frame: (t: number) => string } }

const N = 12; // niches: six pieces, each twice
const R = 2.6; // the rotunda's radius (to a facet's middle), metres
const FACET = 2 * R * Math.tan(Math.PI / N);
const HEIGHT = 3.4;
const DEPTH = 0.42; // how deep a niche goes into the wall
const NICHE = { w: 0.98, h: 1.78 }; // the arch opening

// an outline in metres, y up (the sketch functions draw y down)
const shapeOf = (pts: Pt[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
const pathOf = (pts: Pt[]) => new THREE.Path(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
const grow = (pts: Pt[], d: number): Pt[] => pts.map(([x, y]) => { const l = Math.hypot(x, y) || 1; return [x + (x / l) * d, y + (y / l) * d]; });
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** a soft plaster surface, seeded noise drawn once on a canvas */
function plaster(seed: number, base: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14000; i++) {
    const v = 120 + r() * 80;
    g.fillStyle = `rgba(${v},${v - 8},${v - 18},${0.03 + r() * 0.05})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 4, 1 + r() * 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** a radial glow (LED halo, neon bloom on the wall), drawn once */
function glowTexture(rgb: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 30, 128, 128, 128);
  grd.addColorStop(0, `rgba(${rgb},0.85)`);
  grd.addColorStop(0.5, `rgba(${rgb},0.3)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** soft light in tall strips, like windows behind the camera, fading at top and bottom: what the glass reflects */
function softbox() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 128;
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, "rgba(255,220,170,0)");
  v.addColorStop(0.25, "rgba(255,226,182,0.8)");
  v.addColorStop(0.75, "rgba(255,226,182,0.8)");
  v.addColorStop(1, "rgba(255,220,170,0)");
  // one strip on its own canvas, then copied seven times: a "destination-in" mask on the main canvas
  // would clear everything outside the strip being drawn, in Chrome
  const one = document.createElement("canvas");
  one.width = 120; one.height = 128;
  const o = one.getContext("2d")!;
  o.fillStyle = v;
  o.fillRect(0, 0, 120, 128);
  const h = o.createLinearGradient(0, 0, 120, 0);
  h.addColorStop(0, "rgba(0,0,0,0)"); h.addColorStop(0.3, "rgba(0,0,0,1)"); h.addColorStop(0.7, "rgba(0,0,0,1)"); h.addColorStop(1, "rgba(0,0,0,0)");
  o.globalCompositeOperation = "destination-in";
  o.fillStyle = h;
  o.fillRect(0, 0, 120, 128);
  for (let i = 0; i < 7; i++) g.drawImage(one, 20 + i * 142, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const loadTexture = (src: string) => new Promise<THREE.Texture>((ok, ko) => new THREE.TextureLoader().load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ko));

/** a piece in its niche, and what of it moves with the niche's place */
type Piece = { group: THREE.Group; lights: THREE.Material[]; frame?: THREE.Object3D; explode?: boolean };
let renderer: THREE.WebGLRenderer, composer: EffectComposer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, drum: THREE.Group;
const pieces: { angle: number; p: Piece }[] = [];

window.setup = async ({ w, h, tall, art }) => {
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161412);
  scene.fog = new THREE.Fog(0x161412, 12, 26);

  // the room: dark plaster all round, a floor, warm LED strips standing round it
  const room = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 10, 128, 1, true), new THREE.MeshStandardMaterial({ map: plaster(11, "#2a2724"), roughness: 0.95, side: THREE.BackSide }));
  room.position.y = 1.5;
  scene.add(room);
  const floorTex = plaster(23, "#26231f");
  floorTex.repeat.set(5, 5);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 128), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -HEIGHT / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // behind the camera, a wide band of soft light in tall strips, like windows: whatever its angle, a
  // glass facing the camera shows warm light that slides across it as the rotunda turns
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(12, 12, 5, 96, 1, true, -Math.PI / 2.6, (2 * Math.PI) / 2.6),
    new THREE.MeshBasicMaterial({ map: softbox(), transparent: true, depthWrite: false, side: THREE.BackSide }),
  );
  band.position.y = 0.6;
  scene.add(band);

  // light: a soft warm sky, a key light from the front left that casts the niches' shadows, a rim
  scene.add(new THREE.HemisphereLight(0xf4efe8, 0x1c1a18, 0.45));
  const key = new THREE.SpotLight(0xfff1e2, 85, 24, 0.7, 1, 1.6);
  key.position.set(-4.5, 2.6, 7.5);
  key.target.position.set(0, 0, R);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const rim = new THREE.PointLight(0xffb47a, 18, 16, 1.6);
  rim.position.set(4.5, 1.8, 2.5);
  scene.add(rim);

  // the room as the glass sees it, from where the front niche stands
  const cube = new THREE.WebGLCubeRenderTarget(512);
  const cubeCam = new THREE.CubeCamera(0.1, 30, cube);
  cubeCam.position.set(0, 0.2, R + 0.6);
  scene.add(cubeCam);
  cubeCam.update(renderer, scene);
  const env = new THREE.PMREMGenerator(renderer).fromCubemap(cube.texture).texture;

  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.03, envMap: env, envMapIntensity: 0.8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9bd86, metalness: 1, roughness: 0.28, envMap: env, envMapIntensity: 1.2 });
  const wallTex = plaster(5, "#c4bfb7");
  wallTex.repeat.set(1.2, 2);
  const bump = plaster(9, "#808080");
  bump.repeat.set(1.2, 2);
  const wall = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: bump, bumpScale: 2.2, color: 0xd2cdc5, roughness: 0.88 });
  const nicheBack = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: bump, bumpScale: 1.2, color: 0x5f5850, roughness: 0.95 });
  const oak = new THREE.MeshStandardMaterial({ color: 0xbf9566, roughness: 0.62 });
  const halo = (rgb: string) => new THREE.MeshBasicMaterial({ map: glowTexture(rgb), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  const arts = await Promise.all(art.map(loadTexture));

  // the six pieces, each built at a niche's mouth (z = 0 is the wall's face)
  const mirror = (pts: Pt[], led: boolean, explode = false): Piece => {
    const g = new THREE.Group();
    const lights: THREE.Material[] = [];
    if (led) {
      const hm = halo("255,200,140");
      const box = new THREE.Box2();
      pts.forEach(([x, y]) => box.expandByPoint(new THREE.Vector2(x, y)));
      const sz = box.getSize(new THREE.Vector2());
      const hp = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 1.6, sz.y * 1.35), hm);
      hp.position.z = -0.02;
      g.add(hp);
      lights.push(hm);
    }
    const gl = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(pts), 64), glass);
    gl.position.z = 0.012;
    const ring = shapeOf(grow(pts, 0.028));
    ring.holes.push(pathOf(pts));
    const fr = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 0.026, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 64 }), brass);
    fr.castShadow = true;
    g.add(gl, fr);
    return { group: g, lights, frame: fr, explode };
  };

  const neon = (): Piece => {
    const g = new THREE.Group();
    // a crescent and a star, the tube in warm pink, on a clear plate
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0xffd0e6, emissive: 0xff5fa8, emissiveIntensity: 0, roughness: 0.4 });
    const crescent: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) { const a = Math.PI * 0.25 + (i / 64) * Math.PI * 1.5; crescent.push(new THREE.Vector3(Math.cos(a) * 0.3, Math.sin(a) * 0.3 + 0.05, 0)); }
    for (let i = 64; i >= 0; i--) { const a = Math.PI * 0.32 + (i / 64) * Math.PI * 1.36; crescent.push(new THREE.Vector3(Math.cos(a) * 0.24 - 0.08, Math.sin(a) * 0.24 + 0.05, 0)); }
    const star: THREE.Vector3[] = [];
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2; const r = i % 2 ? 0.045 : 0.11; star.push(new THREE.Vector3(Math.cos(a) * r + 0.2, Math.sin(a) * r + 0.12, 0)); }
    for (const pts of [crescent, star]) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.05), 240, 0.011, 10, true), tubeMat));
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.82), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.05 }));
    plate.position.set(0.03, 0.05, -0.015);
    const hm = halo("255,95,170");
    const hp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), hm);
    hp.position.set(0.03, 0.05, -0.04);
    g.add(plate, hp);
    return { group: g, lights: [tubeMat, hm] };
  };

  const slats = (): Piece => {
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.052, 1.36, 0.045), oak);
      s.position.set(-0.32 + i * 0.08, -0.12, 0);
      s.castShadow = true;
      g.add(s);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.36, 0.012), new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.8 }));
    back.position.set(0, -0.12, -0.03);
    g.add(back);
    return { group: g, lights: [] };
  };

  const painting = (tex: THREE.Texture): Piece => {
    const g = new THREE.Group();
    const img = tex.image as { width: number; height: number };
    const hh = 0.92, ww = Math.min(0.72, (hh * img.width) / img.height);
    const side = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.9 });
    const canvas = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, 0.035), [side, side, side, side, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), side]);
    canvas.castShadow = true;
    canvas.position.y = 0.02;
    g.add(canvas);
    return { group: g, lights: [] };
  };

  const kinds: (() => Piece)[] = [
    () => mirror(blob(0, 0, 0.3, 0.44, 96, 7), true),
    () => neon(),
    () => slats(),
    () => painting(arts[0]),
    () => mirror(sun(0, 0, 0.36, 96), false),
    () => mirror(arch(0, 0, 0.6, 1.22, 96), true, true),
  ];

  // the rotunda: twelve plaster facets, each with an arch-shaped niche, and a cap on top
  drum = new THREE.Group();
  const half = FACET / 2 + 0.01;
  const facetShape = new THREE.Shape([new THREE.Vector2(-half, -HEIGHT / 2), new THREE.Vector2(half, -HEIGHT / 2), new THREE.Vector2(half, HEIGHT / 2), new THREE.Vector2(-half, HEIGHT / 2)]);
  const opening = arch(0, -0.05, NICHE.w, NICHE.h, 96);
  facetShape.holes.push(pathOf(opening));
  const facetGeo = new THREE.ExtrudeGeometry(facetShape, { depth: DEPTH, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 64 });
  const backGeo = new THREE.ShapeGeometry(shapeOf(grow(opening, 0.02)), 64);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const slot = new THREE.Group();
    slot.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    slot.rotation.y = a;
    const facet = new THREE.Mesh(facetGeo, wall);
    facet.position.z = -DEPTH;
    facet.receiveShadow = true;
    facet.castShadow = true;
    const back = new THREE.Mesh(backGeo, nicheBack);
    back.position.z = -DEPTH;
    back.receiveShadow = true;
    const p = kinds[i % kinds.length]();
    p.group.position.y = -0.05;
    slot.add(facet, back, p.group);
    drum.add(slot);
    pieces.push({ angle: a, p });
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R / Math.cos(Math.PI / N), R / Math.cos(Math.PI / N), 0.08, N), wall);
  cap.rotation.y = Math.PI / N;
  cap.position.y = HEIGHT / 2;
  drum.add(cap);
  scene.add(drum);

  // the camera: on a wide screen the rotunda stands right of centre, clear of the title at the left
  camera = new THREE.PerspectiveCamera(tall ? 40 : 30, w / h, 0.1, 40);
  if (tall) { camera.position.set(0, 0.25, R + 7); camera.lookAt(0, 0.1, 0); }
  else { camera.position.set(-2.2, 0.25, R + 7.4); camera.lookAt(-0.9, 0.1, 0); }

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.65, 0.82));
  composer.addPass(new OutputPass());
};

/** the frame at t in [0, 1): the rotunda half a turn on; each piece out of the wall as it faces us */
window.frame = (t: number) => {
  drum.rotation.y = -t * Math.PI;
  for (const { angle, p } of pieces) {
    const facing = Math.cos(angle + drum.rotation.y);
    const out = smooth(0.55, 0.96, facing); // out of the wall and lit
    p.group.position.z = -DEPTH * 0.55 + out * (DEPTH * 0.55 + 0.1);
    for (const m of p.lights) {
      if (m instanceof THREE.MeshStandardMaterial) m.emissiveIntensity = out * 3.2;
      else m.opacity = out * 0.9;
    }
    // the arch mirror's exploded view, right at the front: its frame lifts off the glass
    if (p.explode && p.frame) p.frame.position.z = smooth(0.9, 1, facing) * 0.07;
  }
  composer.render();
  return renderer.domElement.toDataURL("image/png");
};
