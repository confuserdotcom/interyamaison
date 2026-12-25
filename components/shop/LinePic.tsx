import { DrawnMirror, DrawnPiece } from "@/components/piece/DrawnPiece";
import { fromAddress, mirrorSpecOf } from "@/lib/design/document";
import { readDesign, studioQuery } from "@/lib/design/orderLine";
import { pieceSize } from "@/lib/placement";
import { wallHex } from "@/lib/rooms";
import type { CartLine } from "@/lib/shop/order";
import type { PieceSpec } from "@/lib/shop/pieces";

/** the picture's box, 4:5 like the photographs beside it */
const W = 160, H = 200;

/**
 * The picture of a piece made in the studio, which has no photograph: drawn from the choices the
 * line keeps, on the wall colour it was composed on. It works on orders placed before it existed too.
 */
export default function LinePic({ line }: { line: Pick<CartLine, "design" | "config"> }) {
  const query = studioQuery(line);
  const doc = readDesign(line.design) ?? (query ? fromAddress(new URLSearchParams(query)) : null);
  if (!doc) return <span className="line-ph" aria-hidden="true" />;
  const item = doc.items[0], piece = item.piece;
  const mirror = piece.kind === "mirror" ? mirrorSpecOf(doc, { ...item, piece }) : null;
  const size = mirror ? { w: mirror.width, h: mirror.height } : pieceSize(piece as PieceSpec) ?? { w: W * 1.6, h: H * 1.6 };
  const covers = piece.kind === "wallpaper", stands = piece.kind === "wood";
  const k = covers ? W / size.w : Math.min((W * 0.78) / size.w, (H * 0.76) / size.h);
  const x = (W - size.w * k) / 2, y = covers ? 0 : stands ? H - 18 - size.h * k : (H - size.h * k) / 2;
  return (
    <svg className="line-pic line-drawn" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" data-drawn={piece.kind}>
      <rect width={W} height={H} fill={wallHex(doc.wall)} />
      {/* a sign is looked at in the evening */}
      {piece.kind === "neon" && <rect width={W} height={H} fill="#1a120d" opacity={0.86} />}
      {stands && <rect y={H - 18} width={W} height={18} fill="#b99f7c" />}
      <g transform={`translate(${x} ${y}) scale(${k})`}>
        {mirror ? <DrawnMirror spec={mirror} /> : <DrawnPiece piece={piece as PieceSpec} w={size.w} h={size.h} />}
      </g>
    </svg>
  );
}
