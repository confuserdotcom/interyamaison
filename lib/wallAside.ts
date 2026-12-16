/**
 * Furniture that stands against the mirror wall has to make room for the mirrors: the buyer can
 * stand one, two or three floor mirrors there, anywhere along the wall (CON-201). Each piece lists
 * where it may go, best first; it takes the first place that no mirror and no piece placed before
 * it needs, and hides when there is none. All in metres, x along the wall, 0 at its middle.
 */

/** A piece on the mirror wall: the centres it may take, best first, and half its width. */
export type WallPiece = { at: readonly number[]; half: number };

/** A mirror on the wall: its centre and half its width. */
export type WallMirror = { x: number; half: number };

/** air left between a piece and a mirror, or two pieces, m */
export const ASIDE_GAP = 0.1;

/** how close a piece may come to the side walls, m */
const EDGE = 0.05;

/**
 * For each piece, in order, the centre it takes, or null when no place is free (it hides).
 * `W` is the wall's width.
 */
export function aside(pieces: readonly WallPiece[], mirrors: readonly WallMirror[], W: number, gap = ASIDE_GAP): (number | null)[] {
  const taken: [number, number][] = mirrors.map((m) => [m.x - m.half, m.x + m.half]);
  return pieces.map((p) => {
    const x = p.at.find((c) => {
      if (c - p.half < -W / 2 + EDGE || c + p.half > W / 2 - EDGE) return false;
      return taken.every(([a, b]) => c + p.half + gap <= a || c - p.half - gap >= b);
    });
    if (x === undefined) return null;
    taken.push([x - p.half, x + p.half]);
    return x;
  });
}
