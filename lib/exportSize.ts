/**
 * How big the downloaded image is. The 3D view is drawn again, off screen,
 * at about 2.5 times its size on the page, up to 3000 px on its long side,
 * and never more than the graphics card can draw in one piece (drawing in
 * tiles would cut the LED glow at every seam). Pure, so it is tested.
 */

/** how many times the size on the page */
export const EXPORT_SCALE = 2.5;
/** px, the long side at most */
export const EXPORT_MAX = 3000;
/** px, below this a download is not worth having */
export const EXPORT_MIN = 800;
/** frames averaged, each nudged by a fraction of a pixel, for smooth edges */
export const JITTER_FRAMES = 8;
/**
 * ms the averaged frames may take together. On a graphics card all eight fit with room to spare.
 * Where 3D is drawn in software one frame at export size takes about 5 s, and eight held the page
 * for 43 s (CON-307): there the picture keeps its size and gets one frame, so its edges are a
 * little less smooth, and the file lands in seconds.
 */
export const EXPORT_BUDGET_MS = 4000;

/**
 * Whether to draw one more averaged frame, after `done` frames took `elapsedMs` in all: only if
 * another one, at the average time so far, still ends within the budget. The first is always drawn.
 */
export function anotherFrame(done: number, elapsedMs: number, max = JITTER_FRAMES, budgetMs = EXPORT_BUDGET_MS): boolean {
  if (done >= max) return false;
  return elapsedMs + elapsedMs / done <= budgetMs;
}

/**
 * Width and height in px for a view of `w` x `h` CSS px, on a card whose
 * largest drawable side is `gpuMax` px. The view's shape is kept exactly,
 * to the pixel, so what is downloaded is what was on screen.
 */
export function exportSize(w: number, h: number, gpuMax: number, retry = 0): { width: number; height: number } {
  const long = Math.max(w, h);
  // each retry after running out of memory asks for 30 % less
  const cap = Math.min(EXPORT_MAX, gpuMax) * 0.7 ** retry;
  const target = Math.max(Math.min(long * EXPORT_SCALE, cap), Math.min(EXPORT_MIN, cap));
  const k = target / long;
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

/**
 * Sub-pixel offsets for the averaged frames: a spread pattern (Halton 2, 3)
 * centred on zero, so the average sits where an unjittered frame would.
 */
export function jitter(n = JITTER_FRAMES): [number, number][] {
  const halton = (i: number, b: number) => {
    let f = 1, r = 0;
    for (let k = i; k > 0; k = Math.floor(k / b)) { f /= b; r += f * (k % b); }
    return r;
  };
  const pts = Array.from({ length: n }, (_, i) => [halton(i + 1, 2), halton(i + 1, 3)] as [number, number]);
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  return pts.map(([x, y]) => [x - mx, y - my]);
}

/** The file name: interya-arch-80x160.jpg */
export const exportName = (shape: string, width: number, height: number) => `interya-${shape}-${width}x${height}.jpg`;
