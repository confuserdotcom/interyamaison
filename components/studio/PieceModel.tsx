"use client";

import { useRoomSize } from "./rooms";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  ART_FRAME_HEX, ARTWORKS, type NeonSpec, PAPER_HEX, type PieceSpec, WOOD_HEX, neonHeight, neonHex,
} from "@/lib/shop/pieces";


/** an image (site path, stored upload or a data URL) as a texture; null until it has loaded */
function useImage(src: string | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => { if (live) setImg(im); };
    im.src = src;
    return () => { live = false; };
  }, [src]);
  return src ? img : null;
}

const cssFont = (v: string, fallback: string) => {
  const f = typeof document !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue(v).trim() : "";
  return f ? `${f}, ${fallback}` : fallback;
};

/** the glowing tube, drawn once into a texture: a wide soft halo, then the bright core */
function neonCanvas(p: Pick<NeonSpec, "text" | "font" | "color">, image: HTMLImageElement | null, aspect: number) {
  const cw = 2048, ch = Math.round(cw / aspect);
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d")!;
  // an RGB tube is drawn white and coloured live by the material (it runs through the colours)
  const hex = p.color === "rgb" ? "#ffffff" : neonHex(p.color);
  const pad = cw * 0.06;
  // what to light: letters, or the lines of a drawing
  const shape = document.createElement("canvas");
  shape.width = cw; shape.height = ch;
  const s = shape.getContext("2d")!;
  if (image) {
    const k = Math.min((cw - 2 * pad) / image.width, (ch - 2 * pad) / image.height);
    const w = image.width * k, h = image.height * k;
    s.drawImage(image, (cw - w) / 2, (ch - h) / 2, w, h);
    const d = s.getImageData(0, 0, cw, ch);
    let sum = 0, n = 0;
    for (let i = 0; i < d.data.length; i += 16) if (d.data[i + 3] > 20) { sum += d.data[i] + d.data[i + 1] + d.data[i + 2]; n++; }
    const darkLines = n === 0 || sum / n / 3 > 128; // dark ink on light paper (usual) or the reverse
    for (let i = 0; i < d.data.length; i += 4) {
      const l = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
      const on = d.data[i + 3] > 40 && (darkLines ? l < 110 : l > 150);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
      d.data[i + 3] = on ? 255 : 0;
    }
    s.putImageData(d, 0, 0);
  } else {
    const fam = p.font === "script" ? `italic 600 ##px ${cssFont("--font-display", "Georgia, serif")}`
      : p.font === "serif" ? `500 ##px ${cssFont("--font-display", "Georgia, serif")}`
      : p.font === "arabic" ? `600 ##px "Geeza Pro", "Noto Naskh Arabic", "Arabic Typesetting", serif`
      : `500 ##px ${cssFont("--font-text", "system-ui, sans-serif")}`;
    const lines = p.text.split("\n");
    let px = ch / lines.length * 0.78;
    s.font = fam.replace("##", String(px));
    const widest = Math.max(...lines.map((l) => s.measureText(l).width));
    px = Math.min(px, (px * (cw - 2 * pad)) / Math.max(1, widest));
    s.font = fam.replace("##", String(px));
    s.textAlign = "center"; s.textBaseline = "middle"; s.direction = p.font === "arabic" ? "rtl" : "ltr";
    s.lineJoin = "round"; s.lineCap = "round"; s.lineWidth = Math.max(10, px * 0.085); s.strokeStyle = "#fff";
    lines.forEach((l, i) => s.strokeText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * px * 1.05));
  }
  // halo, glow, core
  const tmp = document.createElement("canvas"); tmp.width = cw; tmp.height = ch;
  const tg = tmp.getContext("2d")!;
  const layer = (blur: number, color: string, alpha: number) => {
    tg.clearRect(0, 0, cw, ch);
    tg.save(); tg.drawImage(shape, 0, 0); tg.globalCompositeOperation = "source-in"; tg.fillStyle = color; tg.fillRect(0, 0, cw, ch); tg.restore();
    g.save(); g.globalAlpha = alpha; g.filter = blur ? `blur(${blur}px)` : "none"; g.drawImage(tmp, 0, 0); g.restore();
  };
  layer(60, hex, 0.5);
  layer(18, hex, 0.85);
  layer(0, hex, 1);
  // the hot white core of a lit tube: the same lines, thinner
  const core = document.createElement("canvas"); core.width = cw; core.height = ch;
  const cg = core.getContext("2d")!;
  cg.drawImage(shape, 0, 0);
  cg.globalCompositeOperation = "destination-in";
  cg.filter = "blur(2px)";
  cg.drawImage(shape, 0, 0);
  g.save(); g.globalAlpha = 0.9; g.filter = "brightness(1.6)";
  g.drawImage(core, 0, 0, cw, ch, cw * 0.0015, ch * 0.0015, cw * 0.997, ch * 0.997);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function Neon({ p, image, at }: { p: Extract<PieceSpec, { kind: "neon" }>; image: HTMLImageElement | null; at: At }) {
  const w = p.width / 100;
  const h = image ? Math.max(0.2, (w * image.height) / image.width) : neonHeight(p) / 100;
  // drawn again only when the letters or colour change, not while the brightness slides
  const { text, font, color } = p;
  const tex = useMemo(() => neonCanvas({ text, font, color }, image, w / h), [text, font, color, image, w, h]);
  useEffect(() => () => tex.dispose(), [tex]);
  // hung by its centre: the place's bottom edge plus half the sign
  const cy = (at.y + neonHeight(p) / 2) / 100;
  const hex = p.color === "rgb" ? "#ffffff" : neonHex(p.color);
  // the dimmer: 100 % is full light; the sign stays brighter than white down to about 45 %, so the bloom picks it up
  const k = p.glow / 100;
  // the sign is brighter than white so the bloom picks it up, never the wall
  const glow = useMemo(() => new THREE.Color(2.4 * k, 2.4 * k, 2.4 * k), [k]);
  const tube = useRef<THREE.MeshBasicMaterial>(null);
  const lamp = useRef<THREE.PointLight>(null);
  // RGB: one slow turn of the colour wheel every 12 s, tube and the light it throws together
  useFrame(({ clock, invalidate }) => {
    if (p.color !== "rgb" || !tube.current || !lamp.current) return;
    // the colour keeps turning: the only piece that asks for every frame
    invalidate();
    const hue = (clock.elapsedTime / 12) % 1;
    tube.current.color.setHSL(hue, 1, 0.6).multiplyScalar(2.4 * k);
    lamp.current.color.setHSL(hue, 1, 0.6);
  });
  return (
    <group position={[at.x / 100, cy, 0.02]}>
      {p.backing !== "cut" && (
        <mesh position={[0, 0, -0.004]}>
          <boxGeometry args={[w + 0.04, h + 0.04, 0.005]} />
          {p.backing === "black"
            ? <meshStandardMaterial color="#141414" roughness={0.35} />
            : <meshPhysicalMaterial color="#ffffff" transparent opacity={0.16} roughness={0.05} clearcoat={1} />}
        </mesh>
      )}
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={tube} map={tex} color={glow} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <pointLight ref={lamp} color={hex} intensity={1.1 * k} distance={2.6} decay={2} position={[0, 0, 0.7]} />
    </group>
  );
}

function coverTexture(img: HTMLImageElement, aspect: number) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = Math.round(1024 / aspect);
  const g = c.getContext("2d")!;
  const k = Math.max(c.width / img.width, c.height / img.height);
  g.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function Art({ p, image, at }: { p: Extract<PieceSpec, { kind: "art" }>; image: HTMLImageElement | null; at: At }) {
  const w = p.width / 100, h = p.height / 100;
  const tex = useMemo(() => (image ? coverTexture(image, w / h) : null), [image, w, h]);
  useEffect(() => () => tex?.dispose(), [tex]);
  const f = 0.03;
  return (
    <group position={[at.x / 100, at.y / 100 + h / 2, 0.025]}>
      {p.frame !== "none" && (
        <mesh position={[0, 0, -0.005]} castShadow>
          <boxGeometry args={[w + 2 * f, h + 2 * f, 0.045]} />
          <meshStandardMaterial color={ART_FRAME_HEX[p.frame]} roughness={p.frame === "brass" ? 0.35 : 0.6} metalness={p.frame === "brass" ? 0.8 : 0} />
        </mesh>
      )}
      <mesh position={[0, 0, 0.019]} castShadow>
        <boxGeometry args={[w, h, 0.03]} />
        <meshStandardMaterial color="#f4f0ea" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, 0.0345]}>
        <planeGeometry args={[w, h]} />
        {tex ? <meshStandardMaterial map={tex} roughness={0.8} /> : <meshStandardMaterial color="#d8cfc2" roughness={0.9} />}
      </mesh>
    </group>
  );
}

const SLAT = 0.027, GAP = 0.013;

function Wood({ p, at }: { p: Extract<PieceSpec, { kind: "wood" }>; at: At }) {
  const w = p.width / 100, h = p.height / 100;
  const base = at.y / 100;
  const color = WOOD_HEX[p.wood];
  const n = Math.max(2, Math.floor(w / (SLAT + GAP)));
  const ref = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(SLAT, h, 0.02), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }), n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { o.position.set(-w / 2 + SLAT / 2 + i * (SLAT + GAP), 0, 0.019); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.castShadow = true;
    return m;
  }, [n, w, h, color]);
  useEffect(() => () => { ref.geometry.dispose(); (ref.material as THREE.Material).dispose(); }, [ref]);
  const screen = useMemo(() => (p.style === "screen" ? screenTexture(color) : null), [p.style, color]);
  useEffect(() => () => screen?.dispose(), [screen]);
  return (
    <group position={[at.x / 100, base + h / 2, 0.005]}>
      {p.style === "slats" && (
        <>
          <mesh><boxGeometry args={[w, h, 0.009]} /><meshStandardMaterial color="#1c1a19" roughness={1} /></mesh>
          <primitive object={ref} />
        </>
      )}
      {p.style === "panel" && (
        <mesh castShadow><boxGeometry args={[w, h, 0.018]} /><meshStandardMaterial color={color} roughness={0.6} /></mesh>
      )}
      {p.style === "screen" && screen && (
        <mesh position={[0, 0, 0.04]} castShadow>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial map={screen} alphaTest={0.5} transparent side={THREE.DoubleSide} roughness={0.6} />
        </mesh>
      )}
      {p.led && (
        <>
          <mesh position={[0, h / 2 - 0.01, 0.032]}>
            <boxGeometry args={[w, 0.008, 0.004]} />
            <meshBasicMaterial color={new THREE.Color(3, 2.4, 1.6)} toneMapped={false} />
          </mesh>
          <pointLight color="#ffd49a" intensity={1.2} distance={2} position={[0, h / 2 - 0.15, 0.25]} />
        </>
      )}
    </group>
  );
}

/** a pierced mashrabiya pattern: wood where the alpha is opaque */
function screenTexture(color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = "destination-out";
  const star = (cx: number, cy: number, r: number) => {
    g.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; const rr = i % 2 ? r * 0.62 : r; g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
    g.closePath(); g.fill();
  };
  star(128, 128, 70); star(0, 0, 46); star(256, 0, 46); star(0, 256, 46); star(256, 256, 46);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 6); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** one tile of the wallpaper's pattern, repeated over the whole wall */
function paperTexture(p: Extract<PieceSpec, { kind: "wallpaper" }>, image: HTMLImageElement | null) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const base = PAPER_HEX[p.color];
  const light = "#f6efe4";
  let rep: [number, number] = [6, 3];
  if ((p.pattern === "custom" || p.image) && image) {
    const k = Math.max(512 / image.width, 512 / image.height);
    g.drawImage(image, (512 - image.width * k) / 2, (512 - image.height * k) / 2, image.width * k, image.height * k);
    rep = [4, 2];
  } else {
    g.fillStyle = light; g.fillRect(0, 0, 512, 512);
    g.fillStyle = base; g.strokeStyle = base;
    switch (p.pattern) {
      case "arches":
        for (const [x, y] of [[64, 40], [320, 40], [192, 296], [448, 296], [-64, 296]] as const) {
          g.beginPath(); g.moveTo(x, y + 200); g.lineTo(x, y + 64); g.arc(x + 64, y + 64, 64, Math.PI, 0); g.lineTo(x + 128, y + 200); g.closePath(); g.fill();
        }
        break;
      case "zellige":
        g.fillStyle = base; g.fillRect(0, 0, 512, 512);
        g.fillStyle = light;
        for (const [x, y] of [[128, 128], [384, 384], [384, 128], [128, 384]] as const) {
          g.beginPath();
          for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; const r = i % 2 ? 58 : 92; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
          g.closePath(); g.fill();
        }
        rep = [10, 5];
        break;
      case "stripes":
        for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 52, 512);
        rep = [8, 1];
        break;
      case "palms":
        g.lineWidth = 6;
        for (const [x, y, a] of [[130, 140, -0.4], [380, 360, 0.5], [380, 110, 2.6], [120, 400, 2]] as const) {
          g.save(); g.translate(x, y); g.rotate(a);
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -150); g.stroke();
          for (let i = 1; i < 9; i++) { g.beginPath(); g.ellipse(-30, -i * 16, 34, 8, -0.5, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(30, -i * 16, 34, 8, 0.5, 0, Math.PI * 2); g.fill(); }
          g.restore();
        }
        break;
      case "plain":
      default:
        g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function Paper({ p, image }: { p: Extract<PieceSpec, { kind: "wallpaper" }>; image: HTMLImageElement | null }) {
  const tex = useMemo(() => paperTexture(p, image), [p, image]);
  useEffect(() => () => tex.dispose(), [tex]);
  const { W, H } = useRoomSize();
  return (
    <mesh position={[0, H / 2, 0.003]} receiveShadow>
      <planeGeometry args={[W, H]} />
      <meshStandardMaterial map={tex} roughness={0.92} />
    </mesh>
  );
}

/** where a piece hangs, in cm: its centre from the middle of the wall, its bottom edge from the floor */
export type At = { x: number; y: number };

/** the piece on the wall at `at`; `image` is the resolved picture (site file, upload, or the one kept in this browser) */
export function PieceModel({ p, image, at }: { p: PieceSpec; image?: string; at: At | null }) {
  const src = p.kind === "art" ? (image ?? ARTWORKS[p.art]) : image;
  const img = useImage(src);
  switch (p.kind) {
    case "neon": return <Neon p={p} image={image ? img : null} at={at ?? { x: 0, y: 160 - neonHeight(p) / 2 }} />;
    case "art": return <Art p={p} image={img} at={at ?? { x: 0, y: 110 }} />;
    case "wood": return <Wood p={p} at={at ?? { x: 0, y: 0 }} />;
    case "wallpaper": return <Paper p={p} image={img} />;
  }
}
