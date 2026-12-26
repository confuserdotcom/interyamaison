"use client";

import { DrawnMirror, DrawnPiece } from "@/components/piece/DrawnPiece";
import { type MirrorSpec, spots } from "@/lib/mirror";
import { itemBox } from "@/lib/design/document";
import { type Box, type Furniture, furnitureOf, wallOf } from "@/lib/placement";
import { type RoomId, roomBox, wallHex } from "@/lib/rooms";
import type { PieceSpec } from "@/lib/shop/pieces";
import type { OtherView } from "./Scene";

/** the floor shown under the wall, in cm */
const FLOOR = 34;
const FLOORS: Record<string, string> = { herringbone: "#b48c60", oak: "#c09a6e", terrazzo: "#d6cec2", travertine: "#d3c2a7", zellige: "#c9d0c8", concrete: "#b3aea7" };
/** rooms where one sits or sleeps under the piece; the others have a chest or a table there */
const SOFT = new Set<RoomId>(["living", "bedroom"]);

/** what stands under the piece, as wide and as high as in the 3D room, in its own box */
function Under({ f, room }: { f: Furniture; room: RoomId }) {
  const { w, top: h } = f;
  if (SOFT.has(room)) return (
    <g>
      <rect x={w * 0.03} width={w * 0.94} height={h * 0.7} rx={9} fill="#cbbfae" /><rect y={h * 0.32} width={w * 0.12} height={h * 0.58} rx={7} fill="#c0b3a0" /><rect x={w * 0.88} y={h * 0.32} width={w * 0.12} height={h * 0.58} rx={7} fill="#c0b3a0" />
      <rect x={w * 0.12} y={h * 0.5} width={w * 0.76} height={h * 0.38} rx={6} fill="#d8cdbd" /><path d={`M${w / 2} ${h * 0.5}V${h * 0.7}`} stroke="#a99b87" strokeWidth={0.8} />
      <rect x={w * 0.17} y={h * 0.18} width={w * 0.2} height={h * 0.36} rx={5} fill="#a65f43" /><rect x={w * 0.66} y={h * 0.2} width={w * 0.18} height={h * 0.34} rx={5} fill="#efe7da" />
      <path d={`M${w * 0.08} ${h * 0.9}V${h}M${w * 0.92} ${h * 0.9}V${h}`} stroke="#4a3526" strokeWidth={3} />
    </g>
  );
  const doors = Math.max(2, Math.round(w / 45));
  return (
    <g>
      <rect width={w} height={h * 0.06} fill="#8a6444" /><rect x={2} y={h * 0.06} width={w - 4} height={h * 0.74} fill="#a57c55" />
      {Array.from({ length: doors }, (_, i) => <rect key={i} x={3 + (i * (w - 6)) / doors} y={h * 0.09} width={(w - 6) / doors - 1} height={h * 0.68} fill="none" stroke="#6b4c33" strokeWidth={0.8} />)}
      <path d={`M${w * 0.07} ${h * 0.8}V${h}M${w * 0.93} ${h * 0.8}V${h}`} stroke="#4a3526" strokeWidth={3} />
    </g>
  );
}

/**
 * The wall seen straight on, drawn flat: used when the device cannot show the 3D view
 * (no WebGL, or the graphics context was lost). Same pieces, sizes and places, so the choices stay honest.
 */
export function FlatView({ spec, piece, box, rot = 0, others = [], image, note, help }: {
  spec: MirrorSpec; piece: PieceSpec | null; box: Box | null; rot?: number; others?: OtherView[];
  /** the client's picture, when it is only in this browser */
  image?: string;
  note: string; help: { title: string; text: string };
}) {
  const { width: W, height: H } = roomBox(spec);
  const furniture = furnitureOf(spec.room, wallOf(spec));
  // cm on the wall to SVG units: x from the middle, y up from the floor
  const place = (b: Box, r = 0) => `translate(${b.x - b.w / 2 + W / 2} ${H - b.y - b.h})${r ? ` rotate(${r} ${b.w / 2} ${b.h / 2})` : ""}`;
  const mirrors = (m: MirrorSpec, key: string) => spots(m).map((p, i) => (
    <g key={`${key}${i}`} transform={place({ x: p.x, y: m.mount === "wall" ? m.y + p.dy : 0, w: m.width, h: m.height })}><DrawnMirror spec={m} /></g>
  ));
  const all = [...others.map((o) => ({ piece: o.mirror ? null : (o.item.piece as PieceSpec), mirror: o.mirror, box: itemBox(o.item), rot: o.item.rot, image: o.image })), { piece, mirror: piece ? null : spec, box, rot, image }];
  const paper = all.find((a) => a.piece?.kind === "wallpaper");
  // a wood wall goes under the rest: a neon or a mirror may hang on it (CON-300)
  const hung = all.filter((a) => a.piece?.kind !== "wallpaper").sort((a, b) => Number(b.piece?.kind === "wood") - Number(a.piece?.kind === "wood"));
  const neon = all.some((a) => a.piece?.kind === "neon");
  return (
    <figure className="studio-flat" data-flat>
      <svg viewBox={`0 0 ${W} ${H + FLOOR}`} role="img" aria-label={note}>
        <rect width={W} height={H} fill={wallHex(spec.wall)} />
        {paper?.piece && <DrawnPiece piece={paper.piece} w={W} h={H} image={paper.image} />}
        <rect y={H} width={W} height={FLOOR} fill={FLOORS[spec.floor] ?? "#c0a37c"} />
        <rect y={H - 8} width={W} height={8} fill="#f6f1e8" />
        {/* a sign is looked at in the evening */}
        {neon && <rect width={W} height={H + FLOOR} fill="#1a120d" opacity={0.72} />}
        {hung.map((a, i) => (a.mirror ? mirrors(a.mirror, `m${i}-`) : a.piece && a.box && (
          <g key={i} transform={place(a.box, a.rot)}><DrawnPiece piece={a.piece} w={a.box.w} h={a.box.h} image={a.image} /></g>
        )))}
        {furniture && !hung.some((a) => a.piece?.kind === "wood" && a.box && a.box.y < furniture.top) && (
          <g transform={`translate(${furniture.x - furniture.w / 2 + W / 2} ${H - furniture.top})`} opacity={neon ? 0.5 : 1}><Under f={furniture} room={spec.room} /></g>
        )}
      </svg>
      <figcaption className="studio-note">
        {note}
        <details className="studio-flat-help"><summary>{help.title}</summary><p>{help.text}</p></details>
      </figcaption>
    </figure>
  );
}
