"use client";

import { type MirrorSpec, hasPanel, outerOutline, shapeOutline, spots } from "@/lib/mirror";
import { roomBox, wallHex } from "@/lib/rooms";
import { type Box, furnitureOf, wallOf } from "@/lib/placement";
import { type PieceSpec, neonHex } from "@/lib/shop/pieces";

/**
 * The wall seen straight on, drawn flat: used when the device cannot show the 3D view
 * (no WebGL, or the graphics context was lost). Same sizes and places, so the choices stay honest.
 */
export function FlatView({ spec, piece, box, rot = 0, note }: { spec: MirrorSpec; piece: PieceSpec | null; box: Box | null; rot?: number; note: string }) {
  const { width: W, height: H } = roomBox(spec);
  // cm on the wall to SVG units: x from the middle, y up from the floor
  const sx = (x: number) => x + W / 2, sy = (y: number) => H - y;
  const furniture = furnitureOf(spec.room, wallOf(spec));
  const frame = "#8a6a3f";
  return (
    <figure className="studio-flat" data-flat>
      <svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={note}>
        <rect x={0} y={0} width={W} height={H} fill={wallHex(spec.wall)} />
        <rect x={0} y={H} width={W} height={20} fill="#c8b293" />
        {furniture && (
          <rect x={sx(furniture.x - furniture.w / 2)} y={sy(furniture.top)} width={furniture.w} height={furniture.top} fill="#7b5a3c" opacity={0.85} />
        )}
        {!piece && spots(spec).map((p, i) => {
          const base = spec.mount === "wall" ? spec.y + p.dy : 0;
          // outline is in metres, centred, y up: move it to the mirror's centre on the wall
          const path = (pts: [number, number][]) => pts.map(([x, y], k) => `${k ? "L" : "M"}${sx(p.x + x * 100).toFixed(1)} ${sy(base + spec.height / 2 + y * 100).toFixed(1)}`).join(" ") + "Z";
          const glass = <path d={path(shapeOutline(spec, 48))} fill="#dfe4e6" stroke={spec.frame === "none" ? "#b9c0c4" : frame} strokeWidth={spec.frame === "none" ? 1 : hasPanel(spec) ? 1.5 : 4} />;
          // a frame of its own outline (CON-71): the panel first, the glass set in it
          if (!hasPanel(spec)) return <g key={i}>{glass}</g>;
          return <g key={i}><path d={path(outerOutline(spec, 48))} fill="#a98457" stroke={frame} strokeWidth={4} />{glass}</g>;
        })}
        {piece && piece.kind !== "wallpaper" && box && (
          <g transform={`rotate(${rot} ${sx(box.x)} ${sy(box.y + box.h / 2)})`}>
            <rect
              x={sx(box.x - box.w / 2)} y={sy(box.y + box.h)} width={box.w} height={box.h}
              fill={piece.kind === "neon" ? "rgba(0,0,0,0.04)" : piece.kind === "wood" ? "#a27a52" : "#efe7da"}
              stroke={piece.kind === "neon" ? neonHex(piece.color) : frame} strokeWidth={piece.kind === "neon" ? 2 : 3}
            />
            {piece.kind === "neon" && (
              <text x={sx(box.x)} y={sy(box.y + box.h / 2)} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(box.h * 0.6, 40)} fill={neonHex(piece.color)}>
                {piece.text.split("\n")[0]}
              </text>
            )}
          </g>
        )}
      </svg>
      <figcaption className="studio-note">{note}</figcaption>
    </figure>
  );
}
