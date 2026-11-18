import { stagger } from "./scrollScene";

/**
 * The logo assembling on the home page: the mark's six pieces start spread
 * over a cutting sheet and slide into place one after the other as the
 * reader scrolls past. Offsets are in the logo's own drawing units.
 */
export const PIECES = [
  { id: "block", dx: 250, dy: 130, turn: 9 },
  { id: "arch", dx: -230, dy: 170, turn: -7 },
  { id: "lattice", dx: -300, dy: -70, turn: -12 },
  { id: "dome", dx: 90, dy: -230, turn: 14 },
  { id: "ring", dx: 300, dy: -150, turn: 16 },
  { id: "disk", dx: -250, dy: -200, turn: -18 },
] as const;

const FIRST = 0.04, GAP = 0.08, LEN = 0.2;

/** how far each piece has slid home, 0 (on the sheet) to 1 (locked in place) */
export const assembleTargets = (p: number) => stagger(p, PIECES.length, FIRST, GAP, LEN);

/** the progress at which every piece is home */
export const ASSEMBLE_DONE = FIRST + (PIECES.length - 1) * GAP + LEN;
