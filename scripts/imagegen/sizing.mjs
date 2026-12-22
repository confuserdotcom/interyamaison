/**
 * True-to-size placement: where a product goes on a room's wall, and how big, from its real
 * size in catalogue/sizes.csv. Pure, tested in imagegen.test.ts.
 *
 * A room is described once (in the shoot list), on its own photo:
 *   widthCm   how many centimetres of wall the photo's full width shows, at the wall
 *   hang      [x, y] the point, as fractions of the photo, where a piece's centre goes
 * Measure it on something of known size in the photo: a 120 cm vanity, an 80 cm door leaf.
 */
import { SIZES } from "./engine.mjs";
import { homography, project } from "./perspective.mjs";

/**
 * Reads a size code from sizes.csv: "60x90" (width x height, cm) or "60" (a diameter).
 * @returns {{ wCm: number, hCm: number | null }}
 */
export function parseSize(code) {
  const m = String(code ?? "").trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?$/);
  if (!m) throw new Error(`size code "${code}" is neither "60" nor "60x90"`);
  const n = (s) => Number(s.replace(",", "."));
  return { wCm: n(m[1]), hCm: m[2] ? n(m[2]) : null };
}

/**
 * The box `place` needs ({ x, y, w }: top-left and width as fractions of the output picture),
 * for a product of real width `wCm` whose cutout is `cutW` x `cutH` pixels, on a room photo of
 * `roomW` x `roomH` that place will crop to `aspect` (sharp's centred "cover", as place does).
 * @param {{ widthCm: number, hang: [number, number] }} room
 */
export function boxFor(room, roomW, roomH, aspect, wCm, cutW, cutH) {
  const [W, H] = SIZES[aspect];
  // the part of the room photo that survives the crop to the output's shape
  const keepW = Math.min(roomW, (roomH * W) / H);
  const keepH = Math.min(roomH, (roomW * H) / W);
  const offX = (roomW - keepW) / 2;
  const offY = (roomH - keepH) / 2;
  const pxPerCm = roomW / room.widthCm; // on the room photo
  const wPx = wCm * pxPerCm;
  const hPx = (wPx * cutH) / cutW;
  const cx = room.hang[0] * roomW - offX;
  const cy = room.hang[1] * roomH - offY;
  const box = { x: (cx - wPx / 2) / keepW, y: (cy - hPx / 2) / keepH, w: wPx / keepW };
  const fits = box.x >= 0 && box.y >= 0 && box.x + box.w <= 1 && box.y + hPx / keepH <= 1;
  if (!fits) {
    throw new Error(`a ${wCm} cm piece hung at (${room.hang.join(", ")}) does not fit in a ${aspect} picture of this room: hang it elsewhere, or use a wider aspect`);
  }
  const r = (v) => Math.round(v * 10000) / 10000;
  return { x: r(box.x), y: r(box.y), w: r(box.w) };
}

/**
 * The same, for a wall seen at an angle. The room gives `wall`: the four corners of a rectangle
 * on that wall (fractions of its photo: top-left, top-right, bottom-right, bottom-left) and its
 * real size in cm, e.g. the wall between the vanity top and the ceiling, from corner to corner.
 * `hang` is then the piece's centre as fractions of that rectangle. Returns the piece's four
 * corners in pixels of the output picture, for `warp`.
 * @param {{ wall: { corners: [number, number][], cm: [number, number] }, hang: [number, number] }} room
 * @returns {[number, number][]}
 */
export function quadFor(room, roomW, roomH, aspect, wCm, cutW, cutH) {
  const [W, H] = SIZES[aspect];
  const keepW = Math.min(roomW, (roomH * W) / H);
  const keepH = Math.min(roomH, (roomW * H) / W);
  const offX = (roomW - keepW) / 2;
  const offY = (roomH - keepH) / 2;
  const s = W / keepW; // photo pixels to output pixels
  const [wallW, wallH] = room.wall.cm;
  // the wall's rectangle, in cm, to the output picture
  const to = room.wall.corners.map(([fx, fy]) => [(fx * roomW - offX) * s, (fy * roomH - offY) * s]);
  const H2 = homography([[0, 0], [wallW, 0], [wallW, wallH], [0, wallH]], to);
  const hCm = (wCm * cutH) / cutW;
  const cx = room.hang[0] * wallW, cy = room.hang[1] * wallH;
  const quad = [[cx - wCm / 2, cy - hCm / 2], [cx + wCm / 2, cy - hCm / 2], [cx + wCm / 2, cy + hCm / 2], [cx - wCm / 2, cy + hCm / 2]]
    .map((p) => project(H2, /** @type {[number, number]} */ (p)).map((v) => Math.round(v * 10) / 10));
  const fits = quad.every(([x, y]) => x >= 0 && y >= 0 && x <= W && y <= H);
  if (!fits) {
    throw new Error(`a ${wCm} cm piece hung at (${room.hang.join(", ")}) of this wall does not fit in a ${aspect} picture of the room: hang it elsewhere`);
  }
  return /** @type {[number, number][]} */ (quad);
}
