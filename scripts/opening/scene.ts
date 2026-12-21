// The mirror-cylinder film's scene (CON-368), bundled by scripts/opening/render.mjs and drawn frame by
// frame in a headless Chrome. Our own mirror outlines (lib/sketch.ts, the studio's shapes) stand on a
// drum that turns slowly in a dark plaster room lit by warm LED strips; the glass reflects the room.
//
// Seamless loop: six shapes, each twice, so the drum looks the same after half a turn. The film turns
// it half a turn, so its last frame meets its first. Everything is seeded: the same film every time.
import * as THREE from "three";
import { type Pt, arch, blob, capsule, ellipse, rect, sun, wavy } from "../../lib/sketch";

type Look = { w: number; h: number; tall: boolean };
declare global { interface Window { setup: (l: Look) => void; frame: (t: number) => string } }

const SHAPES: ((w: number, h: number) => Pt[])[] = [
  (w, h) => arch(0, 0, w, h),
  (w, h) => blob(0, 0, w / 2, h / 2, 96, 7),
  (w, h) => capsule(0, 0, w * 0.8, h),
  (w, h) => wavy(0, 0, w, h),
  (w) => ellipse(0, 0, w / 2, w / 2, 96),
  (w) => sun(0, 0, w / 2, 96),
];
const N = 12; // each shape twice
const R = 2.3; // the drum's radius, metres
const PLASTER = 0x2b211b;

// an outline in metres, centred, y up (the sketch functions draw y down)
const shapeOf = (pts: Pt[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
// the same outline grown outward by d (from its centre: our outlines are star-shaped)
const grow = (pts: Pt[], d: number): Pt[] => pts.map(([x, y]) => { const l = Math.hypot(x, y) || 1; return [x + (x / l) * d, y + (y / l) * d]; });

/** a soft warm plaster surface, seeded: tiny noise drawn once on a canvas */
function plaster(seed: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2b211b";
  g.fillRect(0, 0, 512, 512);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) {
    const v = 30 + r() * 26;
    g.fillStyle = `rgba(${v + 14},${v + 6},${v},${0.06 + r() * 0.08})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** a photographer's softbox: warm in the middle, fading to nothing at its edges */
function softbox() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 192;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 96, 10, 64, 96, 96);
  grd.addColorStop(0, "rgba(255,226,180,1)");
  grd.addColorStop(0.55, "rgba(240,180,120,0.75)");
  grd.addColorStop(1, "rgba(200,140,90,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 192);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** the warm halo of a back-lit mirror: a radial glow, drawn once */
function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  grd.addColorStop(0, "rgba(255,196,120,0.9)");
  grd.addColorStop(0.5, "rgba(255,170,90,0.35)");
  grd.addColorStop(1, "rgba(255,150,70,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, drum: THREE.Group;

window.setup = ({ w, h, tall }) => {
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x15100c);
  scene.fog = new THREE.Fog(0x15100c, 7, 16);

  // the room: a plaster cylinder around everything, a floor, warm LED strips standing round it
  const wallTex = plaster(11);
  wallTex.repeat.set(8, 2);
  const room = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 7, 96, 1, true), new THREE.MeshStandardMaterial({ map: wallTex, color: PLASTER, roughness: 0.95, side: THREE.BackSide }));
  room.position.y = 1.5;
  scene.add(room);
  const floorTex = plaster(23);
  floorTex.repeat.set(6, 6);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 96), new THREE.MeshStandardMaterial({ map: floorTex, color: 0x241b16, roughness: 0.85, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  scene.add(floor);
  // warm LED strips standing round the room: thin lines of light in the background and the glass
  const strip = new THREE.MeshBasicMaterial({ color: 0xffc07a });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.2, 0.08), strip);
    s.position.set(Math.cos(a) * 8.6, 1.2, Math.sin(a) * 8.6);
    scene.add(s);
  }
  // soft light panels behind the camera, out of the picture: what the front mirrors reflect, warm
  // highlights that slide across each glass as the drum turns
  const soft = new THREE.MeshBasicMaterial({ map: softbox(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // in an arc right behind the camera, at the mirrors' height: what a mirror facing the camera shows
  for (const [deg, y, wd, ht] of [[-24, 0.5, 2.2, 3.4], [0, 0.9, 1.6, 2.6], [22, 0.3, 2, 3.6]]) {
    const a = (deg * Math.PI) / 180;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), soft);
    p.position.set(Math.sin(a) * 7.8, y, Math.cos(a) * 7.8);
    p.lookAt(0, y, 0);
    scene.add(p);
  }

  scene.add(new THREE.HemisphereLight(0xffe2c0, 0x2a1d14, 0.6));
  const key = new THREE.PointLight(0xffc489, 60, 20, 1.6);
  key.position.set(3.5, 3.2, 5.5);
  scene.add(key);
  const rim = new THREE.PointLight(0xff9f5a, 35, 18, 1.6);
  rim.position.set(-4.5, 1.5, 2);
  scene.add(rim);

  // the room as the glass sees it: one cube render, turned into the reflection map
  const cube = new THREE.WebGLCubeRenderTarget(512);
  const cubeCam = new THREE.CubeCamera(0.1, 30, cube);
  // from where the front mirrors stand, not the drum's middle: that is the room they reflect
  cubeCam.position.set(0, 0.2, R + 0.3);
  scene.add(cubeCam);
  cubeCam.update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(cube.texture).texture;

  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.03, envMap: env, envMapIntensity: 1.6 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xe8d3a6, metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 1.3 });
  const halo = new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const drumMat = new THREE.MeshStandardMaterial({ map: plaster(5), color: 0x6b5443, roughness: 0.92 });

  drum = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.05, R - 0.05, 3.6, 96), drumMat);
  drum.add(core);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const make = SHAPES[i % SHAPES.length];
    const wide = i % SHAPES.length >= 4; // the round and the sun are as wide as they are tall
    const pts = make(wide ? 0.8 : 0.62, wide ? 0.8 : 1.15);
    const m = new THREE.Group();
    // the glass, then a 2 cm brass frame around it, then the halo behind
    const g = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(pts), 48), glass);
    g.position.z = 0.02;
    const ring = shapeOf(grow(pts, 0.032));
    ring.holes.push(new THREE.Path(shapeOf(pts).getPoints(96)));
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 0.03, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 48 }), brass);
    frame.position.z = 0.005;
    const hs = wide ? 1.2 : 1.45;
    const h = new THREE.Mesh(new THREE.PlaneGeometry(hs * (wide ? 1 : 0.8), hs), halo);
    h.position.z = -0.01;
    m.add(h, frame, g);
    m.position.set(Math.sin(a) * R, 0.1, Math.cos(a) * R);
    m.rotation.y = a;
    drum.add(m);
  }
  scene.add(drum);

  camera = new THREE.PerspectiveCamera(tall ? 46 : 34, w / h, 0.1, 40);
  if (tall) camera.position.set(0, 0.35, R + 3.6);
  else camera.position.set(0, 0.45, R + 4.2);
  camera.lookAt(0, 0.1, 0);
};

/** the frame at t in [0, 1): the drum a half turn on, a PNG as a data URL */
window.frame = (t: number) => {
  drum.rotation.y = -t * Math.PI;
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
};
