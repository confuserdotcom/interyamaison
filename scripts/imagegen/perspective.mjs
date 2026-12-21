/**
 * A product on a wall seen at an angle: its photo bent onto the wall's plane (a homography),
 * its own pixels kept, as a camera at that angle would see a flat piece. Pure, tested in
 * imagegen.test.ts. No dependency: a few hundred thousand pixels, sampled once.
 *
 * Corners always go top-left, top-right, bottom-right, bottom-left.
 */

/** @typedef {[number, number]} Pt */

/**
 * The 3 x 3 matrix (row-major, 9 numbers, last one 1) that takes each `from` corner to the
 * matching `to` corner.
 * @param {Pt[]} from @param {Pt[]} to
 */
export function homography(from, to) {
  if (from.length !== 4 || to.length !== 4) throw new Error("a homography needs exactly 4 corners on each side");
  // 8 equations, 8 unknowns: for each pair, x' (g x + h y + 1) = a x + b y + c, same for y'
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i];
    const [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  const h = solve(A);
  return [...h, 1];
}

/** Gaussian elimination with partial pivoting on an n x (n+1) augmented matrix */
export function solve(A) {
  const n = A.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) throw new Error("these corners do not make a quadrilateral: three of them are on one line, or two are the same point");
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[n] / row[i]);
}

/** @param {number[]} H @param {Pt} p @returns {Pt} */
export function project(H, [x, y]) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

/** the inverse matrix, scaled so its last number is 1 */
export function invert(H) {
  const [a, b, c, d, e, f, g, h, i] = H;
  const m = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  return m.map((v) => v / m[8]);
}

/** a quadrilateral whose corners go round one way and do not cross: a wall seen by a camera */
export function isConvex(q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = q[i], [bx, by] = q[(i + 1) % 4], [cx, cy] = q[(i + 2) % 4];
    const z = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (Math.abs(z) < 1e-9) return false;
    if (sign && Math.sign(z) !== sign) return false;
    sign = Math.sign(z);
  }
  return true;
}

/**
 * Bends an RGBA picture onto `quad` (4 points, output pixels) of a transparent `outW` x `outH`
 * canvas. Bilinear, on premultiplied colour so edges do not darken. Shrink the picture to about
 * the quad's size first (sharp, lanczos): bilinear alone aliases when it shrinks a lot.
 * @param {{ data: Uint8Array | Buffer, width: number, height: number }} img  RGBA
 * @param {Pt[]} quad
 * @returns {Uint8Array} RGBA, outW x outH
 */
export function warp(img, quad, outW, outH) {
  if (!isConvex(quad)) throw new Error("the wall's corners cross or fold: give them top-left, top-right, bottom-right, bottom-left");
  const { data, width: w, height: h } = img;
  const back = invert(homography([[0, 0], [w, 0], [w, h], [0, h]], quad));
  const out = new Uint8Array(outW * outH * 4);
  const xs = quad.map((p) => p[0]), ys = quad.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(outW - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(outH - 1, Math.ceil(Math.max(...ys)));
  for (let Y = y0; Y <= y1; Y++) {
    for (let X = x0; X <= x1; X++) {
      // the centre of this output pixel, back in the picture (pixel centres at +0.5)
      const [sx, sy] = project(back, [X + 0.5, Y + 0.5]);
      const fx = sx - 0.5, fy = sy - 0.5;
      if (fx < -0.5 || fy < -0.5 || fx > w - 0.5 || fy > h - 0.5) continue;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      let r = 0, g = 0, b = 0, a = 0;
      for (const [dx, dy, wt] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) {
        const px = Math.min(w - 1, Math.max(0, ix + dx)), py = Math.min(h - 1, Math.max(0, iy + dy));
        const k = (py * w + px) * 4;
        const al = (data[k + 3] / 255) * wt;
        r += data[k] * al; g += data[k + 1] * al; b += data[k + 2] * al; a += al;
      }
      const o = (Y * outW + X) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a);
        out[o + 3] = Math.round(a * 255);
      }
    }
  }
  return out;
}

/**
 * The real size of a rectangle clicked on a wall, from the height of its left edge alone: the
 * one length a person can guess (floor to ceiling, about 260 cm; a door, 200 cm). The width
 * comes from the perspective, through a pinhole camera of horizontal field of view `fovDeg`
 * (a phone's main camera and most room renders: 60 to 70 degrees). Its left and right edges
 * must be vertical lines on the wall, as a room photo's are.
 * @param {Pt[]} corners  pixels of the photo, top-left, top-right, bottom-right, bottom-left
 * @returns {[number, number]} width and height in cm, rounded
 */
export function wallSize(corners, heightCm, photoW, photoH, fovDeg = 65) {
  if (!isConvex(corners)) throw new Error("the wall's corners cross or fold: give them top-left, top-right, bottom-right, bottom-left");
  const f = photoW / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const cx = photoW / 2, cy = photoH / 2;
  const [tl, tr, br, bl] = corners;
  const hL = Math.hypot(bl[0] - tl[0], bl[1] - tl[1]);
  const hR = Math.hypot(br[0] - tr[0], br[1] - tr[1]);
  // a vertical edge's height in pixels says how far it is: Z = f * height / pixels
  const zL = (f * heightCm) / hL;
  const zR = (f * heightCm) / hR;
  const at = ([x, y], z) => [((x - cx) * z) / f, ((y - cy) * z) / f, z];
  const a = at(bl, zL), b = at(br, zR);
  const width = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return [Math.round(width), Math.round(heightCm)];
}

/**
 * Where a point of the photo lies on the wall's rectangle, as fractions of it (0..1 inside):
 * the "hang" a shoot list wants, from a click on the spot.
 * @param {Pt[]} corners  pixels of the photo @param {Pt} p  pixels of the photo
 * @returns {Pt}
 */
export function onWall(corners, p) {
  const H = homography(corners, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  return /** @type {Pt} */ (project(H, p).map((v) => Math.round(v * 1000) / 1000));
}
