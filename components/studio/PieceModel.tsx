"use client";

import { useRoomSize } from "./rooms";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { Neon } from "./NeonModel";
import {
  ART_FRAME_HEX, ARTWORKS, PAPER_HEX, type PieceSpec, WOOD_HEX, neonHeight,
} from "@/lib/shop/pieces";
import { SLAT, SLAT_GAP as GAP } from "@/lib/placement";
import { lattice } from "@/lib/mashrabiya";
import { readMade } from "@/lib/boiserie";
import { Joinery } from "./Joinery";
import { useReal } from "./materials";
import { surface } from "./surfaces";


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

/** how much wall one picture of grain covers, in metres: a veneer leaf, about a plank wide */
const GRAIN_TILE = 0.6;

/**
 * Wood grain for the panel and the screen (CON-304), running up the board. Oak and walnut use the
 * scanned veneer once it has arrived (materials.ts), the made one until then (surfaces.ts), so the
 * wood is never a flat colour. Black and white are stained: their colour, with the oak's grain
 * showing only in relief and sheen. The textures are light copies of shared pictures, each with its
 * own scale and turn; the caller's `per` is how many grain tiles one unit of its UVs spans.
 */
function useGrain(wood: Extract<PieceSpec, { kind: "wood" }>["wood"], per: [number, number]) {
  const real = useReal(wood === "walnut" ? "walnut" : "oak");
  const [px, py] = per;
  const maps = useMemo(() => {
    const scan = wood === "walnut" ? real?.walnut : real?.oak;
    const made = surface(wood === "walnut" ? "walnut" : "oak");
    // a scan's grain runs up the picture (the frames turn it); the made grain runs across it
    const one = (t: THREE.Texture | undefined, turn: number) => {
      if (!t) return undefined;
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.center.set(0.5, 0.5); c.rotation = turn; c.repeat.set(px, py);
      c.needsUpdate = true;
      return c;
    };
    const turn = scan ? 0 : Math.PI / 2;
    const src = scan ?? made;
    const stained = wood === "black" || wood === "white";
    return {
      map: stained ? undefined : one(src.map, turn),
      roughnessMap: one(src.roughnessMap, turn),
      normalMap: one(src.normalMap, turn),
    };
  }, [real, wood, px, py]);
  useEffect(() => () => { maps.map?.dispose(); maps.roughnessMap?.dispose(); maps.normalMap?.dispose(); }, [maps]);
  // a scanned map carries the wood's own colour; a stain or the made grain takes the shop's colour
  const color = maps.map && real ? (wood === "walnut" ? "#a88672" : "#ffffff") : WOOD_HEX[wood];
  return { ...maps, color, roughness: 1, normalScale: new THREE.Vector2(0.55, 0.55) };
}

/** a composed piece is built from its own layout, a plain wood wall from its style */
function WoodOf({ p, at }: { p: Extract<PieceSpec, { kind: "wood" }>; at: At }) {
  const made = useMemo(() => readMade(p.made, p.width, p.height), [p.made, p.width, p.height]);
  return made ? <Joinery wall={made} at={at} /> : <Wood p={p} at={at} />;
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
  // the panel's box maps 0..1 across each face; the screen's board maps its own metres (ExtrudeGeometry)
  const panelGrain = useGrain(p.wood, [w / GRAIN_TILE, h / GRAIN_TILE]);
  const screenGrain = useGrain(p.wood, [1 / GRAIN_TILE, 1 / GRAIN_TILE]);
  const board = useMemo(() => (p.style === "screen" ? screenBoard(w, h) : null), [p.style, w, h]);
  useEffect(() => () => board?.dispose(), [board]);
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
        <mesh position={[0, 0, 0.005]} castShadow receiveShadow>
          <boxGeometry args={[w, h, 0.02]} />
          <meshStandardMaterial key={panelGrain.map?.uuid ?? panelGrain.normalMap?.uuid} {...panelGrain} />
        </mesh>
      )}
      {/* a board of solid wood 2 cm thick, cut through: each star shows its edge, the border is whole;
          its face is where WOOD_FACE.screen (4.5 cm) puts a neon hung on it */}
      {p.style === "screen" && board && (
        <mesh geometry={board} position={[0, 0, 0.02]} castShadow receiveShadow>
          <meshStandardMaterial key={screenGrain.map?.uuid ?? screenGrain.normalMap?.uuid} {...screenGrain} />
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

/** the mashrabiya as a board of real thickness (lib/mashrabiya.ts gives its outlines) */
function screenBoard(w: number, h: number) {
  const l = lattice(w, h);
  const shape = new THREE.Shape(l.outer.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const hole of l.holes) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 1 });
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
    case "wood": return <WoodOf p={p} at={at ?? { x: 0, y: 0 }} />;
    case "wallpaper": return <Paper p={p} image={img} />;
  }
}
