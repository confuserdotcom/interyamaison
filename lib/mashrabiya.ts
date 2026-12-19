/**
 * The mashrabiya screen's pattern (CON-304): a solid border, then whole cells of a lattice, each
 * with an eight-pointed star cut out, and a small diamond where four cells meet. The cells are
 * sized to fill the inner area exactly, so the pattern always ends neatly at the border, at any
 * size the shop allows (30 to 400 cm wide, 60 to 280 cm high). Pure: the studio extrudes these
 * outlines into a board of real thickness, so every cut shows its edge.
 *
 * Units are metres, centred on the board; outlines are counter-clockwise lists of [x, y].
 */
export type Pt = [number, number];
export type Lattice = { outer: Pt[]; holes: Pt[][]; cols: number; rows: number; cell: [number, number]; border: number };

const CELL = 0.3;
/** the border, and the bars between cut-outs, never thinner than this */
export const MIN_BAR = 0.02;

const star = (cx: number, cy: number, r: number, inner: number): Pt[] =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    const rr = i % 2 ? r * inner : r;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as Pt;
  });

const diamond = (cx: number, cy: number, r: number): Pt[] => [[cx + r, cy], [cx, cy + r], [cx - r, cy], [cx, cy - r]];

export function lattice(width: number, height: number): Lattice {
  // a border of about 6 % of the short side, between 3 and 6 cm
  const border = Math.min(0.06, Math.max(0.03, Math.min(width, height) * 0.06));
  const iw = width - 2 * border, ih = height - 2 * border;
  const cols = Math.max(1, Math.round(iw / CELL)), rows = Math.max(1, Math.round(ih / CELL));
  const cw = iw / cols, ch = ih / rows;
  // the stars fill most of their cell, as on a real screen: wood bars of about a seventh of a cell
  const r = (Math.min(cw, ch) / 2) * 0.86;
  const holes: Pt[][] = [];
  const x0 = -iw / 2, y0 = -ih / 2;
  for (let i = 0; i < cols; i++)
    // the khatam: two squares turned on each other, whose inner points sit at cos 45° / cos 22.5°
    for (let j = 0; j < rows; j++) holes.push(star(x0 + (i + 0.5) * cw, y0 + (j + 0.5) * ch, r, Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8)));
  // where four cells meet, inside the border only
  const d = Math.min(cw, ch) * 0.14;
  for (let i = 1; i < cols; i++)
    for (let j = 1; j < rows; j++) holes.push(diamond(x0 + i * cw, y0 + j * ch, d));
  const hw = width / 2, hh = height / 2;
  return { outer: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], holes, cols, rows, cell: [cw, ch], border };
}
