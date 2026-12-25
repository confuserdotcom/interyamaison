"use client";

import { type MirrorSpec, hasPanel, insetOutline, isOpen, outerOutline, shapeOutline, spacerPoints, spots } from "@/lib/mirror";
import { roomBox, wallHex } from "@/lib/rooms";
import { type Box, furnitureOf, wallOf } from "@/lib/placement";
import { finishColour } from "@/lib/boiserie";
import { type PieceSpec, madeOf, neonHex } from "@/lib/shop/pieces";
import { NEON_FAMILY } from "@/components/neon/faces";
import type { NeonIcon } from "@/lib/neon/icons";
import { neonText } from "@/lib/neon/spacing";

/** the shape beside a neon's words, as a character, for the flat picture shown without 3D */
const ICON_GLYPH: Record<NeonIcon, string> = { heart: "♥", moon: "☾", star: "★", bolt: "⚡", crescent: "☪" };

/**
 * The wall seen straight on, drawn flat: used when the device cannot show the 3D view
 * (no WebGL, or the graphics context was lost). Same sizes and places, so the choices stay honest.
 */
export function FlatView({ spec, piece, box, rot = 0, others = [], note }: { spec: MirrorSpec; piece: PieceSpec | null; box: Box | null; rot?: number; others?: Box[]; note: string }) {
  const { width: W, height: H } = roomBox(spec);
  // cm on the wall to SVG units: x from the middle, y up from the floor
  const sx = (x: number) => x + W / 2, sy = (y: number) => H - y;
  const furniture = furnitureOf(spec.room, wallOf(spec));
  const frame = "#8a6a3f";
  // the other pieces on the wall (CON-32): their place and size, quieter than the one in hand
  const rest = others.map((o, i) => (
    <rect key={`o${i}`} x={sx(o.x - o.w / 2)} y={sy(o.y + o.h)} width={o.w} height={o.h} fill="#efe7da" stroke={frame} strokeWidth={2} opacity={0.75} />
  ));
  // a wood wall goes under them: a neon may hang on it (CON-300)
  const under = piece?.kind === "wood";
  return (
    <figure className="studio-flat" data-flat>
      <svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={note}>
        <rect x={0} y={0} width={W} height={H} fill={wallHex(spec.wall)} />
        <rect x={0} y={H} width={W} height={20} fill="#c8b293" />
        {furniture && (
          <rect x={sx(furniture.x - furniture.w / 2)} y={sy(furniture.top)} width={furniture.w} height={furniture.top} fill="#7b5a3c" opacity={0.85} />
        )}
        {!under && rest}
        {!piece && spots(spec).map((p, i) => {
          const base = spec.mount === "wall" ? spec.y + p.dy : 0;
          // outline is in metres, centred, y up: move it to the mirror's centre on the wall
          const path = (pts: [number, number][]) => pts.map(([x, y], k) => `${k ? "L" : "M"}${sx(p.x + x * 100).toFixed(1)} ${sy(base + spec.height / 2 + y * 100).toFixed(1)}`).join(" ") + "Z";
          const glass = <path d={path(shapeOutline(spec, 48))} fill="#dfe4e6" stroke={spec.frame === "none" ? "#b9c0c4" : frame} strokeWidth={spec.frame === "none" ? 1 : hasPanel(spec) ? 1.5 : 4} />;
          const outer = outerOutline(spec, 48);
          // a double line (CON-84): a thin second line just inside the frame
          const second = spec.double && spec.frame !== "none" ? <path d={path(hasPanel(spec) ? insetOutline(outer, 0.03) : insetOutline(outer, -0.05))} fill="none" stroke={frame} strokeWidth={1.2} /> : null;
          // a frame of its own outline (CON-71): the panel first, the glass set in it
          if (!hasPanel(spec)) return <g key={i}>{glass}{second}</g>;
          // an open frame (CON-84): the wall shows between, the glass held by spacers
          if (isOpen(spec)) {
            const at = (pt: [number, number]) => [sx(p.x + pt[0] * 100), sy(base + spec.height / 2 + pt[1] * 100)];
            return (
              <g key={i}>
                <path d={path(outer)} fill="none" stroke={frame} strokeWidth={4} />
                {second}
                {spacerPoints(spec, 48).map(([a, b], k) => { const [x1, y1] = at(a), [x2, y2] = at(b); return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={frame} strokeWidth={1.5} />; })}
                {glass}
              </g>
            );
          }
          return <g key={i}><path d={path(outer)} fill="#a98457" stroke={frame} strokeWidth={4} />{second}{glass}</g>;
        })}
        {piece && piece.kind !== "wallpaper" && box && (
          <g transform={`rotate(${rot} ${sx(box.x)} ${sy(box.y + box.h / 2)})`}>
            <rect
              x={sx(box.x - box.w / 2)} y={sy(box.y + box.h)} width={box.w} height={box.h}
              fill={piece.kind === "neon" ? "rgba(0,0,0,0.04)" : piece.kind === "wood" ? (piece.made ? finishColour(madeOf(piece)!.wood) : "#a27a52") : "#efe7da"}
              stroke={piece.kind === "neon" ? neonHex(piece.color) : frame} strokeWidth={piece.kind === "neon" ? 2 : 3}
            />
            {piece.kind === "neon" && (
              <text x={sx(box.x)} y={sy(box.y + box.h / 2)} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(box.h * 0.6, 40)} style={{ fontFamily: NEON_FAMILY[piece.font] }} fill={neonHex(piece.color)}>
                {piece.icon && piece.iconAt === "start" ? `${ICON_GLYPH[piece.icon]} ` : ""}{neonText(piece.font, piece.text.split("\n")[0])}{piece.icon && piece.iconAt !== "start" ? ` ${ICON_GLYPH[piece.icon]}` : ""}
              </text>
            )}
          </g>
        )}
        {under && rest}
      </svg>
      <figcaption className="studio-note">{note}</figcaption>
    </figure>
  );
}
