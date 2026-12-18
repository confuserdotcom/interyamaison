"use client";

import { useRoomSize } from "./rooms";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { Neon } from "./NeonModel";
import {
  ART_FRAME_HEX, ARTWORKS, PAPER_HEX, type PieceSpec, WOOD_HEX, neonHeight,
} from "@/lib/shop/pieces";
import { SLAT, SLAT_GAP as GAP } from "@/lib/placement";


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
        {/* the key gives the picture its own material: setting `map` on the placeholder's material in place
            does not recompile its shader (three.js only does that on needsUpdate), so the print stayed blank (CON-248) */}
        {tex ? <meshStandardMaterial key={tex.uuid} map={tex} roughness={0.8} /> : <meshStandardMaterial key="blank" color="#d8cfc2" roughness={0.9} />}
      </mesh>
    </group>
  );
}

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
          {/* the backing comes in front of the skirting (16 mm), which would show white between the slats */}
          <mesh position={[0, 0, 0.004]}><boxGeometry args={[w, h, 0.018]} /><meshStandardMaterial color="#1c1a19" roughness={1} /></mesh>
          <primitive object={ref} />
        </>
      )}
      {p.style === "panel" && (
        <mesh position={[0, 0, 0.005]} castShadow><boxGeometry args={[w, h, 0.02]} /><meshStandardMaterial color={color} roughness={0.6} /></mesh>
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
