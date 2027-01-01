"use client";

import { doorState } from "@/lib/door";
import { useAddedLight } from "./addedLight";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { neonCssFont } from "@/components/neon/faces";
import { fadeStep, neonLight } from "@/lib/neon/effects";
import { type NeonFont, isArabicFont } from "@/lib/neon/fonts";
import { type NeonIcon, iconOutlines } from "@/lib/neon/icons";
import { LAYOUT, neonLines } from "@/lib/neon/size";
import { neonText } from "@/lib/neon/spacing";
import { wallGlow } from "@/lib/neonGlow";
import { type P2, traceTubes } from "@/lib/neonPath";
import { cutPlate } from "@/lib/neonPlate";
import { TUBE_RADIUS, tubeGeometry, tubeRadius } from "@/lib/neonTube";
import { type NeonSpec, neonHeight, neonHex, neonIcon, neonSecondColor } from "@/lib/shop/pieces";
import { LightCtx, SignsOff } from "./roomLight";

/** split: the row, in mask pixels, between the first line of words and the rest (CON-264) */
type Px = { m: Uint8Array; w: number; h: number; split?: number };

/** px: the lettering is traced at this width: fine enough for smooth curves, quick enough to redo as the client types */
const TRACE_W = 800;

const toMask = (c: HTMLCanvasElement, lit: (r: number, g: number, b: number, a: number) => boolean): Px => {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  const m = new Uint8Array(c.width * c.height);
  for (let i = 0; i < m.length; i++) if (d[i * 4 + 3]) m[i] = lit(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]) ? 1 : 0;
  return { m, w: c.width, h: c.height };
};

/**
 * the words, filled, as large as the sign allows; the lines sit as close as their letters do without
 * touching. A shape (CON-266) sits beside the block of words, after it in reading order unless `first`,
 * about a line tall, drawn as an outline that is traced into the same tube.
 */
function wordMask(text: string, font: NeonFont, aspect: number, icon?: NeonIcon, first = false): Px {
  const c = document.createElement("canvas");
  c.width = TRACE_W; c.height = Math.max(8, Math.round(TRACE_W / aspect));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const lines = neonLines(text).map((l) => neonText(font, l));
  if (!lines.length) return { m: new Uint8Array(c.width * c.height), w: c.width, h: c.height };
  const set = (px: number) => { g.font = neonCssFont(font, `${px}px`); g.direction = isArabicFont(font) ? "rtl" : "ltr"; g.textAlign = "left"; g.textBaseline = "alphabetic"; };
  set(100);
  const box = lines.map((l) => g.measureText(l));
  // each baseline, at 100 px: clear of the line above, and no closer than hand-written lines are
  const base = [box[0].actualBoundingBoxAscent];
  for (let i = 1; i < lines.length; i++) base.push(base[i - 1] + Math.max(LAYOUT.line, box[i - 1].actualBoundingBoxDescent + box[i].actualBoundingBoxAscent + LAYOUT.between));
  const tall = base.at(-1)! + box.at(-1)!.actualBoundingBoxDescent;
  const ink = box.map((b) => b.actualBoundingBoxLeft + b.actualBoundingBoxRight);
  // the shape, at 100 px: about a line tall, never taller than the words, with a letter's gap before it
  const side = icon ? Math.min(tall, LAYOUT.iconSide) : 0, gap = icon ? LAYOUT.iconGap : 0;
  const pad = TRACE_W * LAYOUT.margin;
  const k = Math.min((c.width - 2 * pad) / Math.max(1, Math.max(...ink) + gap + side), (c.height - 2 * pad) / Math.max(1, tall));
  set(100 * k);
  g.fillStyle = "#fff";
  const top = (c.height - tall * k) / 2;
  // the words' middle moves aside to make room; in Arabic "after" is to the left
  const left = isArabicFont(font) !== first;
  const shift = ((gap + side) * k) / 2 * (icon ? (left ? 1 : -1) : 0);
  lines.forEach((l, i) => g.fillText(l, (c.width - ink[i] * k) / 2 + shift + box[i].actualBoundingBoxLeft * k, top + base[i] * k));
  if (icon) {
    const s = side * k, x0 = left ? (c.width - (Math.max(...ink) + gap + side) * k) / 2 : (c.width + (Math.max(...ink) + gap - side) * k) / 2;
    const y0 = top + ((tall - side) / 2) * k;
    g.strokeStyle = "#fff"; g.lineWidth = Math.max(5, s * 0.075); g.lineJoin = "round"; g.lineCap = "round";
    for (const o of iconOutlines(icon)) {
      g.beginPath();
      o.forEach(([x, y], i) => (i ? g.lineTo(x0 + x * s, y0 + y * s) : g.moveTo(x0 + x * s, y0 + y * s)));
      g.closePath(); g.stroke();
    }
  }
  // halfway between the first line's lowest ink and the second line's highest
  const split = lines.length > 1 ? top + ((base[0] + box[0].actualBoundingBoxDescent + base[1] - box[1].actualBoundingBoxAscent) / 2) * k : undefined;
  const px = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer), m = new Uint8Array(px.length);
  // a pixel is one number, its opacity on top: lit when more than half covered
  for (let i = 0; i < m.length; i++) m[i] = px[i] >>> 31;
  return { m, w: c.width, h: c.height, split };
}

/** the lines of a drawing: dark ink on light paper (usual) or the reverse */
function drawingMask(image: HTMLImageElement, aspect: number): Px {
  const c = document.createElement("canvas");
  c.width = TRACE_W; c.height = Math.max(8, Math.round(TRACE_W / aspect));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pad = TRACE_W * 0.06;
  const k = Math.min((c.width - 2 * pad) / image.width, (c.height - 2 * pad) / image.height);
  g.drawImage(image, (c.width - image.width * k) / 2, (c.height - image.height * k) / 2, image.width * k, image.height * k);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 20) { sum += d[i] + d[i + 1] + d[i + 2]; n++; }
  const dark = n === 0 || sum / n / 3 > 128;
  return toMask(c, (r, gr, b, a) => a > 40 && (dark ? (r + gr + b) / 3 < 110 : (r + gr + b) / 3 > 150));
}

/** true once the lettering has arrived: traced before that, the sign would be bent in a fallback font */
function useLettering(font: NeonFont, text: string, off: boolean) {
  const key = `${font}|${text}`;
  const [ready, setReady] = useState("");
  useEffect(() => {
    if (off) return;
    let live = true;
    // a font that cannot load still gets a sign, in the fallback
    const done = () => { if (live) setReady(key); };
    document.fonts.load(neonCssFont(font, "100px"), text).then(done, done);
    return () => { live = false; };
  }, [font, text, key, off]);
  return off || ready === key;
}

/** m: the plate stands this far off the wall on its stand-offs */
const STANDOFF = 0.02;
/** m: how far a plate cut to shape reaches past the tubes */
const MARGIN = 0.03;
/** m: how far round the sign its light is drawn on the wall */
const REACH = 0.55;

/** everything made from the letters: the tubes, their light on the wall, the plate, its fixings and the glints */
function build(px: Px, w: number, h: number, backing: NeonSpec["backing"], two: boolean, rtl: boolean) {
  const { paths, stroke } = traceTubes(px.m, px.w, px.h);
  const r = Math.max(TUBE_RADIUS.min, Math.min(tubeRadius(stroke * 1.25, px.w, w), w * 0.0105));
  // each tube belongs to the first line or to the rest, by where its middle lies
  const below = (p: P2[]) => px.split !== undefined && p.reduce((a, q) => a + q[1], 0) / p.length > px.split;
  const bands = [paths.filter((p) => !below(p)), paths.filter(below)];
  const rows = bands[1].length ? 2 : 1;
  // a two-colour sign lights its rows in two colours; otherwise they are one group of light
  const groups = two ? bands : [paths, []];
  const parts = bands.filter((g) => g.length).map((g) => {
    const t = tubeGeometry(g, { pw: px.w, ph: px.h, w, h }, r);
    const n = t.attributes.position.count, band = g === bands[1] ? 1 : 0;
    // 0 on the first line's tubes, 1 on the others': the shader takes that line's colour
    t.setAttribute("line", new THREE.Float32BufferAttribute(new Float32Array(n).fill(two ? band : 0), 1));
    t.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    // how far along the words in reading order, 0 to 1: the written effect lights up to here (CON-265)
    const order = new Float32Array(n), pos = t.attributes.position;
    for (let i = 0; i < n; i++) {
      const x = Math.min(1, Math.max(0, pos.getX(i) / w + 0.5));
      order[i] = (band + (rtl ? 1 - x : x)) / rows;
    }
    t.setAttribute("order", new THREE.Float32BufferAttribute(order, 1));
    return t;
  });
  const tubes = parts.length > 1 ? mergeGeometries(parts)! : parts[0] ?? new THREE.BufferGeometry();
  if (parts.length > 1) for (const t of parts) t.dispose();
  const m = ([x, y]: P2): P2 => [(x / px.w - 0.5) * w, (0.5 - y / px.h) * h];
  const lines = paths.map((p) => p.map(m));

  // the light each group of tubes throws on the wall, kept as a texture of its own: one, or two on a
  // two-colour sign
  const gw = w + 2 * REACH, gh = h + 2 * REACH;
  const cast = (group: P2[][]) => {
    if (!group.length) return null;
    const glow = wallGlow(group.map((p) => p.map(m)), gw, gh);
    const half = new Uint16Array(glow.w * glow.h * 4).fill(THREE.DataUtils.toHalfFloat(1));
    for (let y = 0; y < glow.h; y++) for (let x = 0; x < glow.w; x++) {
      // a data texture starts at the bottom row; white, with the strength (0 to 1) in alpha, so the
      // corner shading returns as the light fades and not at the texture's edge (lightColors in lib/glow.ts)
      half[(y * glow.w + x) * 4 + 3] = THREE.DataUtils.toHalfFloat(glow.data[(glow.h - 1 - y) * glow.w + x]);
    }
    const t = new THREE.DataTexture(half, glow.w, glow.h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  const light = cast(groups[0]), light2 = cast(groups[1]);

  // the plate: cut round the words, or a rectangle with eased corners
  const shape = new THREE.Shape();
  let mounts: P2[];
  const cut = backing === "cut" ? cutPlate(paths, (MARGIN / w) * px.w, px.w / Math.max(60, Math.min(260, w / 0.006))) : null;
  if (cut) {
    const o = cut.outline.map(m);
    const curve = new THREE.CatmullRomCurve3(o.slice(0, -1).map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal");
    shape.setFromPoints(curve.getPoints(Math.min(600, o.length * 4)).map((p) => new THREE.Vector2(p.x, p.y)));
    mounts = cut.mounts.map(m);
  } else {
    const x = w / 2 + 0.02, y = h / 2 + 0.02, c = 0.018;
    shape.moveTo(-x + c, -y).lineTo(x - c, -y).quadraticCurveTo(x, -y, x, -y + c).lineTo(x, y - c).quadraticCurveTo(x, y, x - c, y)
      .lineTo(-x + c, y).quadraticCurveTo(-x, y, -x, y - c).lineTo(-x, -y + c).quadraticCurveTo(-x, -y, -x + c, -y);
    mounts = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]): P2 => [sx * (x - 0.025), sy * (y - 0.025)]);
  }
  const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.005);
  const pins = mounts.map(([x, y]) => new THREE.CylinderGeometry(0.006, 0.006, STANDOFF + 0.004, 12).rotateX(Math.PI / 2).translate(x, y, -STANDOFF / 2 + 0.002));
  const fixings = mergeGeometries(pins)!;
  for (const q of pins) q.dispose();
  // the cable leaves the lowest point of the tubes, a little right of the middle when there is a choice
  const foot = lines.flat().reduce<P2>((a, b) => (b[1] - b[0] * 0.05 < a[1] - a[0] * 0.05 ? b : a), [0, h / 2]);

  // glints: places along the tubes, spread evenly, each with a moment of its own
  const spots: number[] = [], seeds: number[] = [];
  let run = 0.02, k = 1;
  for (const p of lines) for (let i = 1; i < p.length; i++) {
    const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    for (; run < L; run += 0.04) {
      const t = run / L;
      // low-discrepancy numbers: scattered, and the same sign every time
      const a = (k * 0.61803) % 1, b = (k * 0.75488) % 1;
      spots.push(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t + (a - 0.5) * r * 1.4, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t + (b - 0.5) * r * 1.4, r * 2.1);
      seeds.push(a, b); k++;
    }
    run -= L;
  }
  const glints = new THREE.BufferGeometry();
  glints.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  glints.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 2));

  return {
    tubes, light, light2, plate, fixings, glints, gw, gh, foot,
    dispose() { tubes.dispose(); light?.dispose(); light2?.dispose(); plate.dispose(); fixings.dispose(); glints.dispose(); },
  };
}

const TUBE_VERT = `
  attribute float line; attribute float order;
  varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vLine; varying float vOrder;
  void main() {
    vLine = line; vOrder = order;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position;
    gl_Position = projectionMatrix * mv;
  }`;
/**
 * A lit tube: milky silicone round a line of LEDs. Looked at straight on it is almost white, the
 * colour gathers at its edges. Glitter adds a shimmer that runs along the glass.
 */
const TUBE_FRAG = `
  uniform vec3 uColor; uniform vec3 uColor2; uniform float uGain; uniform float uTime; uniform float uGlitter; uniform float uDay; uniform float uProgress;
  varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vLine; varying float vOrder;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  void main() {
    vec3 col = mix(uColor, uColor2, vLine);
    float f = abs(dot(normalize(vN), normalize(vV)));
    float core = smoothstep(0.55, 0.93, f);
    // at night the edge stays under the tone curve's knee: pushed above it, its colour would wash out to white too
    vec3 night = mix(col * 0.36, mix(col, vec3(1.0), 0.72), core) * 2.3;
    // by day the eye is not dark-adapted and the room is bright: a burnt-white core would vanish
    // against the sunny wall, so the tube reads as solid colour, just above the wall's own light
    // and a pale tube (pink, amber) shows its dye: the same hue, deeper, as bright as it was
    float top = max(col.r, max(col.g, col.b));
    vec3 dye = pow(col, vec3(1.8)); dye *= top / max(max(dye.r, max(dye.g, dye.b)), 1e-3);
    vec3 day = mix(dye * 0.9, mix(dye, vec3(1.0), 0.22), core) * 1.35;
    vec3 c = mix(night, day, uDay) * uGain;
    if (uGlitter > 0.0) {
      vec2 g = floor(vP.xy / 0.011);
      float t = sin(uTime * (1.6 + 3.2 * hash(g)) + 6.283 * hash(g + 7.0));
      c *= 1.0 + uGlitter * (1.6 * pow(max(t, 0.0), 12.0) - 0.28);
    }
    // written on: lit up to where the light has reached, the rest a dark tube (1 = all lit)
    float reach = uProgress * 1.03 - 0.015;
    c *= mix(0.05, 1.0, 1.0 - smoothstep(reach, reach + 0.012, vOrder));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;
const GLINT_VERT = `
  attribute vec2 seed; uniform float uTime; uniform float uPx; varying float vA; varying float vT;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // each shines for a moment, one after another, never all together
    float t = fract(uTime * (0.2 + 0.2 * seed.y) + seed.x * 7.0);
    vA = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.07, 0.3, t)); vT = seed.x * 1.2;
    gl_PointSize = uPx * (0.07 + 0.13 * seed.y * seed.y) * vA / -mv.z;
    gl_Position = vA > 0.01 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
/** a four-pointed glint with a hot centre */
const GLINT_FRAG = `
  uniform vec3 uColor; uniform float uGain; varying float vA; varying float vT;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float s = sin(vT), k = cos(vT); p = mat2(k, -s, s, k) * p;
    vec2 a = abs(p); float edge = 1.0 - smoothstep(0.6, 1.0, length(p));
    float star = exp(-a.x * 22.0) * exp(-a.y * 3.0) + exp(-a.y * 22.0) * exp(-a.x * 3.0);
    float l = (star + 1.4 * exp(-dot(p, p) * 60.0)) * edge * vA;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.85) * l * uGain, l);
    #include <colorspace_fragment>
  }`;

const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** an LED neon sign: lit tubes on a plate, off the wall, with the light they throw on it (CON-218, CON-260) */
export function Neon({ p, image, at }: { p: NeonSpec; image: HTMLImageElement | null; at: { x: number; y: number } }) {
  const w = p.width / 100;
  const h = image ? Math.max(0.2, (w * image.height) / image.width) : neonHeight(p) / 100;
  const { text, font, backing } = p;
  const ready = useLettering(font, text, !!image);
  const second = neonSecondColor(p);
  const icon = neonIcon(p);
  const two = !!second;
  // made again only when the letters, the size or the plate change, not while the colour or brightness slides
  const sign = useMemo(() => (ready ? build(image ? drawingMask(image, w / h) : wordMask(text, font, w / h, icon, p.iconAt === "start"), w, h, backing, two, !image && isArabicFont(font)) : null), [ready, text, font, image, w, h, backing, two, icon, p.iconAt]);
  useEffect(() => () => sign?.dispose(), [sign]);

  const dayLamps = useContext(LightCtx).day.lamps;
  const off = useContext(SignsOff);
  const added = useAddedLight(backing !== "black");
  const rgb = p.color === "rgb";
  const hex = neonHex(p.color);
  // the dimmer: 100 % is full light
  const k = p.glow / 100;
  const color = useMemo(() => new THREE.Color(hex), [hex]);
  const hex2 = second ? neonHex(second) : hex;
  const color2 = useMemo(() => new THREE.Color(hex2), [hex2]);
  const tube = useRef<THREE.ShaderMaterial>(null);
  const glint = useRef<THREE.ShaderMaterial>(null);
  const wall = useRef<THREE.MeshBasicMaterial>(null);
  const wall2 = useRef<THREE.MeshBasicMaterial>(null);
  const tubeMesh = useRef<THREE.Mesh>(null);
  const rim = useRef<THREE.MeshBasicMaterial>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const tubeU = useMemo(() => ({ uColor: { value: new THREE.Color() }, uGain: { value: 1 }, uTime: { value: 0 }, uGlitter: { value: 0 }, uDay: { value: 0 }, uColor2: { value: new THREE.Color() }, uProgress: { value: 1 } }), []);
  const glintU = useMemo(() => ({ uColor: { value: new THREE.Color() }, uGain: { value: 1 }, uTime: { value: 0 }, uPx: { value: 1000 } }), []);

  /** the whole sign at one moment: tubes, wall, plate edge, lamp and glints move together */
  const mid = useMemo(() => new THREE.Color(), []);
  const paint = (c: THREE.Color, c2: THREE.Color, level: number, time: number, px?: number, progress = 1) => {
    const l = off ? 0 : k * level;
    // what is written so far lights the wall and the room in proportion
    const lw = l * progress;
    // a sunlit room: the tubes have to outshine it, and their glow on the wall all but vanishes
    const sunny = 1 - dayLamps;
    const t = tube.current?.uniforms, g = glint.current?.uniforms;
    if (t) { t.uColor.value.copy(c); t.uColor2.value.copy(c2); t.uGain.value = l; t.uDay.value = sunny; t.uTime.value = time; t.uGlitter.value = p.fx === "glitter" ? 1 : 0; t.uProgress.value = progress; }
    if (g) { g.uColor.value.copy(c); g.uGain.value = 5 * l; g.uTime.value = time; if (px) g.uPx.value = px; }
    // light on a wall looks deeper than the tube it comes from: the tube is nearly white, its glow is not
    const wl = (0.5 - 0.38 * sunny) * lw;
    wall.current?.color.setRGB(c.r ** 1.5, c.g ** 1.5, c.b ** 1.5).multiplyScalar(wl);
    wall2.current?.color.setRGB(c2.r ** 1.5, c2.g ** 1.5, c2.b ** 1.5).multiplyScalar(wl);
    // the plate's edge and the light on the room take both colours together
    mid.copy(c).lerp(c2, 0.5);
    // switched off, the cut edge of clear acrylic only catches the room's light
    if (off) rim.current?.color.setScalar(0.35); else rim.current?.color.copy(mid).multiplyScalar(1.3 * lw);
    if (lamp.current) { lamp.current.color.copy(mid); lamp.current.intensity = 0.7 * lw; }
  };
  const moving = !off && (rgb || p.fx !== "steady");
  // the unlit tube: milky silicone with a hint of its colour, shaded by the room like anything else
  // written on each tube's vertices, so a two-colour sign shows both tints switched off too
  useEffect(() => {
    const at = tubeMesh.current?.geometry.attributes;
    if (!at?.color || !at.line) return;
    const tint = (x: string) => new THREE.Color("#efece6").lerp(new THREE.Color(rgb ? "#ffffff" : x), 0.28);
    const [a, b] = [tint(hex), tint(hex2)];
    for (let i = 0; i < at.color.count; i++) { const c = at.line.getX(i) > 0.5 ? b : a; at.color.setXYZ(i, c.r, c.g, c.b); }
    at.color.needsUpdate = true;
  }, [sign, hex, hex2, rgb, off]);
  useEffect(() => { paint(color, color2, 1, 1.3); });
  const turned = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock, camera, size, viewport, invalidate }) => {
    const px = size.height * viewport.dpr * camera.projectionMatrix.elements[5] / 2;
    const rest = still();
    const time = rest ? 1.3 : clock.elapsedTime;
    // the colour-changing tube: one slow turn of the wheel every 12 s; fading, it steps to the next
    // colour while it is dark (fadeStep)
    const hue = p.fx === "fade" ? (fadeStep(time) * 0.17) % 1 : (time / 12) % 1;
    const c = rgb ? turned.setHSL(hue, 1, 0.6) : color;
    // a visitor who wants less motion sees the sign fully lit and still, whatever its effect
    const { level, progress } = rest ? { level: 1, progress: 1 } : neonLight(p.fx, time);
    // the colour-changing tube is one colour all over (neonSecondColor), so it turns both together
    paint(c, rgb ? c : color2, level, time, px, progress);
    // a moving light asks for every frame; a steady one, or a visitor who wants less motion, for none
    if (moving && !rest && doorState() !== "parked") invalidate();
  });

  if (!sign) return null;
  // hung by its centre: the place's bottom edge plus half the sign
  const cy = (at.y + neonHeight(p) / 2) / 100;
  const drop = Math.max(0, cy + sign.foot[1]);
  const black = backing === "black";
  return (
    // the group's z = 0 is the plate's face, STANDOFF off the wall
    <group position={[at.x / 100, cy, STANDOFF]}>
      {/* the light on the wall; on a black plate it lands on the plate instead */}
      {!off && (
        <mesh position={[0, 0, black ? 0.0005 : -STANDOFF + 0.002]} renderOrder={1}>
          <planeGeometry args={[sign.gw, sign.gh]} />
          <meshBasicMaterial key={added.key} ref={wall} map={sign.light} transparent toneMapped={false} depthWrite={false} {...added.props} />
        </mesh>
      )}
      {/* a second colour throws its own light, a layer like the first */}
      {!off && sign.light2 && (
        <mesh position={[0, 0, black ? 0.0006 : -STANDOFF + 0.0022]} renderOrder={1}>
          <planeGeometry args={[sign.gw, sign.gh]} />
          <meshBasicMaterial key={added.key} ref={wall2} map={sign.light2} transparent toneMapped={false} depthWrite={false} {...added.props} />
        </mesh>
      )}
      <mesh geometry={sign.plate} renderOrder={2}>
        {black
          ? <meshStandardMaterial attach="material-0" color="#141414" roughness={0.85} />
          // satin-polished acrylic: a sharp finish showed the sign's own lamp as a hot white dot in the middle
          : <meshPhysicalMaterial attach="material-0" color="#ffffff" transparent opacity={0.07} roughness={0.35} clearcoat={1} clearcoatRoughness={0.45} depthWrite={false} />}
        {/* acrylic carries light to its cut edge, which glows faintly in the sign's colour */}
        {black
          ? <meshStandardMaterial attach="material-1" color="#0c0c0c" roughness={0.4} />
          : <meshBasicMaterial ref={rim} attach="material-1" transparent opacity={0.55} depthWrite={false} />}
      </mesh>
      <mesh geometry={sign.fixings}>
        <meshStandardMaterial color="#cfccc6" metalness={0.35} roughness={0.35} />
      </mesh>
      <mesh ref={tubeMesh} geometry={sign.tubes} renderOrder={3}>
        {off
          ? <meshStandardMaterial vertexColors roughness={0.45} />
          : <shaderMaterial ref={tube} uniforms={tubeU} vertexShader={TUBE_VERT} fragmentShader={TUBE_FRAG} toneMapped={false} />}
      </mesh>
      {p.fx === "glitter" && !off && (
        <points geometry={sign.glints} renderOrder={4} frustumCulled={false}>
          <shaderMaterial ref={glint} uniforms={glintU} vertexShader={GLINT_VERT} fragmentShader={GLINT_FRAG} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
        </points>
      )}
      {drop > 0.02 && (
        <mesh position={[sign.foot[0], sign.foot[1] - drop / 2, -STANDOFF + 0.003]}>
          <cylinderGeometry args={[0.002, 0.002, drop, 6]} />
          <meshStandardMaterial color="#d9d5cf" transparent opacity={0.6} roughness={0.5} />
        </mesh>
      )}
      {!off && <pointLight ref={lamp} distance={3.4} decay={2} position={[0, 0, 0.6]} />}
    </group>
  );
}
