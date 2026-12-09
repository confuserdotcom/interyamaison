// A mirror cut to the visitor's own design: an SVG or DXF file, or a shape
// drawn with a finger or the mouse. Everything here is pure and runs in the
// browser only: the file never leaves the visitor's device in this step.
//
// The way through:
//   file or stroke -> contours (polylines, closed or not)
//   -> loose pieces chained into loops -> the one outer loop
//   -> checked (closed, one piece, no crossing)
//   -> simplified to at most 48 points, in whole millimetres at the chosen
//      width: that is what the link carries, and what gets made
//   -> checked again at that size (inside curves, size limits).
// Points are y-down, like SVG and like the shapes in lib/sketch.ts.

import type { Pt } from "./sketch";

export type { Pt };

/**
 * The tightest inside curve the atelier can cut in mirror glass, mm.
 *
 * PROVISIONAL (CON-70, 2026-12-09): the workshop has not given its own limit,
 * so this follows the glass trade's rule rather than the cutter's: an inside
 * corner in glass needs a radius at least the glass's thickness, and glass
 * shops that cut on CNC glass machines publish 12 mm as their floor for 3 to
 * 12 mm glass (Viracon, "Notches"). A tighter curve concentrates stress and the
 * glass cracks there, when cut or later. Other tools reach tighter, but they
 * are not the limit for a mirror: a 6 mm router bit leaves 3 mm in wood or MDF,
 * and an abrasive waterjet about 0.5 to 0.75 mm. Mirrors here are 4 to 5 mm
 * thick, so 12 mm is safely above the thickness rule. See ADR 0009. When the
 * workshop gives its real limit, change this one number.
 */
export const BIT_RADIUS_MM = 12;
/** the most points the outline keeps: it travels in the link */
export const MAX_POINTS = 48;
/** the largest file read, bytes */
export const MAX_FILE = 2_000_000;

export type Contour = { pts: Pt[]; closed: boolean };

export type ProblemCode = "empty" | "unreadable" | "open" | "pieces" | "crossing" | "radius" | "size";
export type Problem = { code: ProblemCode; detail?: number };

/** The design as it is kept: corners in mm around the middle, y down. */
export type CustomShape = { mm: Pt[] };

export type Limits = { width: readonly [number, number]; height: readonly [number, number] };

// ── small geometry ──────────────────────────────────────────

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function signedArea(pts: Pt[]) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % pts.length];
    s += x * ny - nx * y;
  }
  return s / 2;
}

function bounds(pts: Pt[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Does the point lie inside the closed polygon? (even-odd) */
function inside([px, py]: Pt, poly: Pt[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function cross(a: Pt, b: Pt, c: Pt) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Do segments ab and cd cross (touching ends do not count)? */
function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt) {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Does a closed polygon cross itself? Neighbouring edges share a corner and are skipped. */
export function selfCrosses(pts: Pt[]) {
  const n = pts.length;
  // a grid of cells keeps this quick on a dense outline
  const b = bounds(pts);
  const cells = Math.max(1, Math.round(Math.sqrt(n)));
  const cw = (b.w || 1) / cells, ch = (b.h || 1) / cells;
  const grid = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const cx0 = Math.floor((Math.min(p[0], q[0]) - b.x0) / cw), cx1 = Math.floor((Math.max(p[0], q[0]) - b.x0) / cw);
    const cy0 = Math.floor((Math.min(p[1], q[1]) - b.y0) / ch), cy1 = Math.floor((Math.max(p[1], q[1]) - b.y0) / ch);
    for (let gx = cx0; gx <= cx1; gx++)
      for (let gy = cy0; gy <= cy1; gy++) {
        const key = gx * 100003 + gy;
        const list = grid.get(key);
        if (list) list.push(i); else grid.set(key, [i]);
      }
  }
  for (const list of grid.values())
    for (let a = 0; a < list.length; a++)
      for (let c = a + 1; c < list.length; c++) {
        const i = list[a], j = list[c];
        if (Math.abs(i - j) <= 1 || Math.abs(i - j) === n - 1) continue;
        if (segmentsCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
      }
  return false;
}

// ── curves to points ────────────────────────────────────────

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps = 16): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

const quad = (p0: Pt, p1: Pt, p2: Pt): Pt[] =>
  cubic(p0, [p0[0] + (2 / 3) * (p1[0] - p0[0]), p0[1] + (2 / 3) * (p1[1] - p0[1])], [p2[0] + (2 / 3) * (p1[0] - p2[0]), p2[1] + (2 / 3) * (p1[1] - p2[1])], p2);

/** Points along a circular arc, from angle a0 to a1 (radians), not including the start. */
function arcPoints(cx: number, cy: number, rx: number, ry: number, phi: number, a0: number, a1: number): Pt[] {
  const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 24)));
  const c = Math.cos(phi), s = Math.sin(phi);
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const x = rx * Math.cos(a), y = ry * Math.sin(a);
    out.push([cx + c * x - s * y, cy + s * x + c * y]);
  }
  return out;
}

/** The SVG elliptical arc from p0 to p1 (the "endpoint" form), as points. */
function svgArc(p0: Pt, rx: number, ry: number, rotDeg: number, large: boolean, sweep: boolean, p1: Pt): Pt[] {
  if (rx === 0 || ry === 0 || (p0[0] === p1[0] && p0[1] === p1[1])) return [p1];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const phi = (rotDeg * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi);
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2;
  const x1 = c * dx + s * dy, y1 = -s * dx + c * dy;
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  let k = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) k = -k;
  const cxp = (k * rx * y1) / ry, cyp = (-k * ry * x1) / rx;
  const cx = c * cxp - s * cyp + (p0[0] + p1[0]) / 2, cy = s * cxp + c * cyp + (p0[1] + p1[1]) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const a0 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry);
  let da = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
  if (!sweep && da > 0) da -= 2 * Math.PI;
  else if (sweep && da < 0) da += 2 * Math.PI;
  const pts = arcPoints(cx, cy, rx, ry, phi, a0, a0 + da);
  pts[pts.length - 1] = p1;
  return pts;
}

// ── SVG ─────────────────────────────────────────────────────

type M = [number, number, number, number, number, number];
const IDENTITY: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: M, [x, y]: Pt): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

const NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const nums = (s: string) => (s.match(NUM) ?? []).map(Number);

function parseTransform(s: string | undefined): M {
  let m = IDENTITY;
  if (!s) return m;
  for (const [, fn, args] of s.matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)) {
    const a = nums(args);
    let t: M = IDENTITY;
    if (fn === "matrix" && a.length === 6) t = a as M;
    else if (fn === "translate") t = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (fn === "scale") t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === "rotate") {
      const r = ((a[0] ?? 0) * Math.PI) / 180, c = Math.cos(r), s2 = Math.sin(r);
      const [cx, cy] = [a[1] ?? 0, a[2] ?? 0];
      t = mul(mul([1, 0, 0, 1, cx, cy], [c, s2, -s2, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else if (fn === "skewX") t = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (fn === "skewY") t = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = mul(m, t);
  }
  return m;
}

function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, k, , v1, v2] of s.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[k] = v1 ?? v2 ?? "";
  // style="" may also carry a transform-free display:none: such parts are skipped
  return out;
}

/** The subpaths of an SVG path's "d", as points. */
export function pathContours(d: string): Contour[] {
  const tokens = d.match(/[a-df-zA-DF-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: Contour[] = [];
  let cur: Pt[] = [], start: Pt = [0, 0], p: Pt = [0, 0], cmd = "", i = 0;
  let lastCtrl: Pt | null = null, lastCmd = "";
  const num = () => Number(tokens[i++]);
  const flag = () => {
    // arc flags can be written without separators ("a10 10 0 01 5 5")
    const t = tokens[i];
    if (t && /^[01]\d/.test(t)) { tokens[i] = t.slice(1); return t[0] === "1"; }
    i++;
    return t === "1";
  };
  const end = (closed: boolean) => {
    if (cur.length > 1) out.push({ pts: cur, closed });
    cur = [];
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    else if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase() && cmd !== "z" ? true : false;
    const C = cmd.toUpperCase();
    const at = (x: number, y: number): Pt => (rel ? [p[0] + x, p[1] + y] : [x, y]);
    if (C === "Z") {
      end(true); p = start; lastCtrl = null; lastCmd = "Z";
      cmd = "";
      continue;
    }
    if (i >= tokens.length || /[a-zA-Z]/.test(tokens[i])) { cmd = ""; continue; }
    // drawing on after a Z, without a new M, starts again where the last subpath began
    if (!cur.length && C !== "M") cur = [p];
    switch (C) {
      case "M": {
        end(false);
        p = at(num(), num()); start = p; cur = [p];
        cmd = rel ? "l" : "L"; // further pairs are lines
        lastCtrl = null; lastCmd = "M";
        continue;
      }
      case "L": p = at(num(), num()); cur.push(p); lastCtrl = null; break;
      case "H": { const x = num(); p = [rel ? p[0] + x : x, p[1]]; cur.push(p); lastCtrl = null; break; }
      case "V": { const y = num(); p = [p[0], rel ? p[1] + y : y]; cur.push(p); lastCtrl = null; break; }
      case "C": {
        const c1 = at(num(), num()), c2 = at(num(), num()), e = at(num(), num());
        cur.push(...cubic(p, c1, c2, e)); lastCtrl = c2; p = e; break;
      }
      case "S": {
        const c1: Pt = lastCtrl && /[CS]/.test(lastCmd) ? [2 * p[0] - lastCtrl[0], 2 * p[1] - lastCtrl[1]] : p;
        const c2 = at(num(), num()), e = at(num(), num());
        cur.push(...cubic(p, c1, c2, e)); lastCtrl = c2; p = e; break;
      }
      case "Q": {
        const c = at(num(), num()), e = at(num(), num());
        cur.push(...quad(p, c, e)); lastCtrl = c; p = e; break;
      }
      case "T": {
        const c: Pt = lastCtrl && /[QT]/.test(lastCmd) ? [2 * p[0] - lastCtrl[0], 2 * p[1] - lastCtrl[1]] : p;
        const e = at(num(), num());
        cur.push(...quad(p, c, e)); lastCtrl = c; p = e; break;
      }
      case "A": {
        const rx = num(), ry = num(), rot = num(), large = flag(), sweep = flag(), e = at(num(), num());
        cur.push(...svgArc(p, rx, ry, rot, large, sweep, e)); lastCtrl = null; p = e; break;
      }
      default: i++;
    }
    lastCmd = C;
  }
  end(false);
  // a subpath that ends where it started is closed, even without Z; the repeated last point goes
  return out.map((c) => {
    const back = c.pts.length > 2 && dist(c.pts[0], c.pts[c.pts.length - 1]) < 1e-9;
    return back ? { pts: c.pts.slice(0, -1), closed: true } : c;
  });
}

function ellipsePts(cx: number, cy: number, rx: number, ry: number): Pt[] {
  return Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
}

/** Every outline in an SVG file: paths, polygons, polylines, rectangles, circles, ellipses and lines. */
export function parseSvg(text: string): Contour[] {
  const out: Contour[] = [];
  const stack: M[] = [IDENTITY];
  // comments, definitions and clip paths draw nothing
  const src = text.replace(/<!--[\s\S]*?-->/g, "").replace(/<(defs|clipPath|mask|symbol|style|metadata|title|desc)\b[\s\S]*?<\/\1>/g, "");
  for (const [, close, tag, body, self] of src.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const name = tag.toLowerCase();
    if (close) { if (name === "g" || name === "svg" || name === "a") stack.pop(); continue; }
    const a = attrs(body);
    if (/display\s*:\s*none/.test(a.style ?? "") || a.display === "none") { if (!self && (name === "g" || name === "svg" || name === "a")) stack.push(IDENTITY); continue; }
    const m = mul(stack[stack.length - 1] ?? IDENTITY, parseTransform(a.transform));
    if (name === "g" || name === "a" || name === "svg") { if (!self) stack.push(name === "svg" ? stack[stack.length - 1] ?? IDENTITY : m); continue; }
    const f = (k: string, d = 0) => (a[k] !== undefined && a[k] !== "" ? parseFloat(a[k]) : d);
    let shapes: Contour[] = [];
    if (name === "path" && a.d) shapes = pathContours(a.d);
    else if (name === "polygon" || name === "polyline") {
      const v = nums(a.points ?? "");
      const pts: Pt[] = [];
      for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k], v[k + 1]]);
      if (pts.length > 1) shapes = [{ pts, closed: name === "polygon" }];
    } else if (name === "rect") {
      const x = f("x"), y = f("y"), w = f("width"), h = f("height");
      if (w > 0 && h > 0) shapes = [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }];
    } else if (name === "circle") {
      const r = f("r");
      if (r > 0) shapes = [{ pts: ellipsePts(f("cx"), f("cy"), r, r), closed: true }];
    } else if (name === "ellipse") {
      const rx = f("rx"), ry = f("ry");
      if (rx > 0 && ry > 0) shapes = [{ pts: ellipsePts(f("cx"), f("cy"), rx, ry), closed: true }];
    } else if (name === "line") {
      shapes = [{ pts: [[f("x1"), f("y1")], [f("x2"), f("y2")]], closed: false }];
    }
    for (const c of shapes) out.push({ pts: c.pts.map((p) => apply(m, p)), closed: c.closed });
  }
  return out;
}

// ── DXF ─────────────────────────────────────────────────────

/** A bulge between two polyline corners is an arc: tan(angle / 4). */
function bulgeArc(a: Pt, b: Pt, bulge: number): Pt[] {
  if (Math.abs(bulge) < 1e-9) return [b];
  const theta = 4 * Math.atan(bulge);
  const chord = dist(a, b);
  const r = chord / (2 * Math.sin(theta / 2));
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  // centre: off the chord's middle, on the side the bulge turns towards
  const h = r * Math.cos(theta / 2);
  const nx = -(b[1] - a[1]) / chord, ny = (b[0] - a[0]) / chord;
  const cx = mx + nx * h, cy = my + ny * h;
  const a0 = Math.atan2(a[1] - cy, a[0] - cx);
  const pts = arcPoints(cx, cy, Math.abs(r), Math.abs(r), 0, a0, a0 + theta);
  pts[pts.length - 1] = b;
  return pts;
}

function bulged(corners: Pt[], bulges: number[], closed: boolean): Pt[] {
  if (!corners.length) return [];
  const out: Pt[] = [corners[0]];
  const m = closed ? corners.length : corners.length - 1;
  for (let i = 0; i < m; i++) out.push(...bulgeArc(corners[i], corners[(i + 1) % corners.length], bulges[i] ?? 0));
  if (closed) out.pop();
  return out;
}

/** de Boor: a B-spline of the given degree, knots and control points, as points. */
function bspline(ctrl: Pt[], knots: number[], degree: number, steps: number): Pt[] {
  const n = ctrl.length;
  if (knots.length !== n + degree + 1) {
    // an unusual knot vector: a clamped uniform one in its place
    knots = [];
    for (let i = 0; i <= n + degree; i++) knots.push(i <= degree ? 0 : i >= n ? n - degree : i - degree);
  }
  const t0 = knots[degree], t1 = knots[n];
  const out: Pt[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s === steps ? t1 - 1e-9 * (t1 - t0) : t0 + ((t1 - t0) * s) / steps;
    let k = degree;
    while (k < n - 1 && knots[k + 1] <= t) k++;
    const d = Array.from({ length: degree + 1 }, (_, j) => [...ctrl[j + k - degree]] as Pt);
    for (let r = 1; r <= degree; r++)
      for (let j = degree; j >= r; j--) {
        const i = j + k - degree;
        const den = knots[i + degree - r + 1] - knots[i];
        const alpha = den === 0 ? 0 : (t - knots[i]) / den;
        d[j] = [(1 - alpha) * d[j - 1][0] + alpha * d[j][0], (1 - alpha) * d[j - 1][1] + alpha * d[j][1]];
      }
    out.push(d[degree]);
  }
  return out;
}

/**
 * Every outline in a DXF file's entities: LWPOLYLINE, POLYLINE, LINE, ARC,
 * CIRCLE and SPLINE. DXF's y points up: it is turned to y down here.
 */
export function parseDxf(text: string): Contour[] {
  const lines = text.split(/\r?\n/);
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) return [];
    pairs.push([code, lines[i + 1].trim()]);
  }
  // only what is drawn: the ENTITIES section, else the whole file
  let from = pairs.findIndex(([c, v], i) => c === 2 && v === "ENTITIES" && pairs[i - 1]?.[1] === "SECTION");
  from = from < 0 ? 0 : from + 1;
  const ents: { type: string; data: [number, string][] }[] = [];
  for (let i = from; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c === 0) {
      if (v === "ENDSEC") break;
      ents.push({ type: v, data: [] });
    } else ents[ents.length - 1]?.data.push([c, v]);
  }
  const out: Contour[] = [];
  const flip = (p: Pt): Pt => [p[0], -p[1]];
  const get = (d: [number, string][], code: number, dflt = 0) => {
    const f = d.find(([c]) => c === code);
    return f ? parseFloat(f[1]) : dflt;
  };
  for (let e = 0; e < ents.length; e++) {
    const { type, data } = ents[e];
    if (type === "LWPOLYLINE") {
      const corners: Pt[] = [], bulges: number[] = [];
      for (const [c, v] of data) {
        if (c === 10) { corners.push([parseFloat(v), 0]); bulges.push(0); }
        else if (c === 20 && corners.length) corners[corners.length - 1][1] = parseFloat(v);
        else if (c === 42 && corners.length) bulges[bulges.length - 1] = parseFloat(v);
      }
      const closed = (get(data, 70) & 1) === 1;
      if (corners.length > 1) out.push({ pts: bulged(corners, bulges, closed).map(flip), closed });
    } else if (type === "POLYLINE") {
      const closed = (get(data, 70) & 1) === 1;
      const corners: Pt[] = [], bulges: number[] = [];
      while (ents[e + 1]?.type === "VERTEX") {
        const v = ents[++e].data;
        corners.push([get(v, 10), get(v, 20)]);
        bulges.push(get(v, 42));
      }
      if (ents[e + 1]?.type === "SEQEND") e++;
      if (corners.length > 1) out.push({ pts: bulged(corners, bulges, closed).map(flip), closed });
    } else if (type === "LINE") {
      out.push({ pts: [flip([get(data, 10), get(data, 20)]), flip([get(data, 11), get(data, 21)])], closed: false });
    } else if (type === "ARC") {
      const cx = get(data, 10), cy = get(data, 20), r = get(data, 40);
      const a0 = (get(data, 50) * Math.PI) / 180;
      let a1 = (get(data, 51) * Math.PI) / 180;
      while (a1 <= a0) a1 += 2 * Math.PI;
      const start: Pt = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
      if (r > 0) out.push({ pts: [start, ...arcPoints(cx, cy, r, r, 0, a0, a1)].map(flip), closed: false });
    } else if (type === "CIRCLE") {
      const r = get(data, 40);
      if (r > 0) out.push({ pts: ellipsePts(get(data, 10), get(data, 20), r, r).map(flip), closed: true });
    } else if (type === "SPLINE") {
      const flags = get(data, 70), degree = get(data, 71, 3);
      const knots: number[] = [], ctrl: Pt[] = [], fit: Pt[] = [];
      for (const [c, v] of data) {
        if (c === 40) knots.push(parseFloat(v));
        else if (c === 10) ctrl.push([parseFloat(v), 0]);
        else if (c === 20 && ctrl.length) ctrl[ctrl.length - 1][1] = parseFloat(v);
        else if (c === 11) fit.push([parseFloat(v), 0]);
        else if (c === 21 && fit.length) fit[fit.length - 1][1] = parseFloat(v);
      }
      const closed = (flags & 1) === 1;
      let pts: Pt[] = [];
      if (ctrl.length > degree) pts = bspline(ctrl, knots, degree, Math.max(32, ctrl.length * 12));
      else if (fit.length > 1) pts = fit;
      if (pts.length > 1) {
        const shut = closed || dist(pts[0], pts[pts.length - 1]) < 1e-9;
        if (shut && dist(pts[0], pts[pts.length - 1]) < 1e-9) pts = pts.slice(0, -1);
        out.push({ pts: pts.map(flip), closed: shut });
      }
    }
  }
  return out;
}

// ── contours to one outline ─────────────────────────────────

/** the widest gap closed on its own, as a share of the design's size: a slip of the pen, not a missing side */
export const GAP = 0.03;
/** a piece no larger than this share of the design is a speck (a dot, a stray handle), not a shape */
const SPECK = 0.02;

/**
 * Joins pieces whose ends lie within `tol` of each other, and closes a loop
 * whose two ends meet. Ends within `same` are one point; further apart, both
 * are kept and the gap between them becomes a straight edge. `gaps` counts
 * those edges.
 */
function join(pieces: Pt[][], tol: number, same: number): { loops: Contour[]; gaps: number } {
  const loops: Contour[] = [];
  const open = pieces.map((p) => [...p]);
  let gaps = 0;
  const glue = (a: Pt[], b: Pt[]) => {
    const d = dist(a[a.length - 1], b[0]);
    if (d > same) gaps++;
    return d > same ? [...a, ...b] : [...a, ...b.slice(1)];
  };
  while (open.length) {
    let cur = open.shift()!;
    let grew = true;
    while (grew) {
      grew = false;
      if (cur.length > 2 && dist(cur[0], cur[cur.length - 1]) <= tol) break;
      for (let i = 0; i < open.length; i++) {
        const o = open[i], head = cur[cur.length - 1];
        if (dist(head, o[0]) <= tol) cur = glue(cur, o);
        else if (dist(head, o[o.length - 1]) <= tol) cur = glue(cur, [...o].reverse());
        else if (dist(cur[0], o[o.length - 1]) <= tol) cur = glue(o, cur);
        else if (dist(cur[0], o[0]) <= tol) cur = glue([...o].reverse(), cur);
        else continue;
        open.splice(i, 1);
        grew = true;
        break;
      }
    }
    const d = dist(cur[0], cur[cur.length - 1]);
    if (cur.length > 2 && d <= tol) {
      if (d > same) gaps++;
      loops.push({ pts: d > same ? cur : cur.slice(0, -1), closed: true });
    } else loops.push({ pts: cur, closed: false });
  }
  return { loops, gaps };
}

/** Joins open pieces end to end into loops (a DXF often draws a shape as separate lines and arcs). */
export function chain(contours: Contour[]): Contour[] {
  const all = contours.flatMap((c) => c.pts);
  if (!all.length) return [];
  const b = bounds(all);
  const tol = Math.max(b.w, b.h) * 1e-3;
  return [...contours.filter((c) => c.closed), ...join(contours.filter((c) => !c.closed).map((c) => c.pts), tol, tol).loops];
}

/** what was put right in a file on its way in, to tell the client */
export type Fixes = { gaps: number; specks: number };
export type Outlines = { ok: true; outlines: Pt[][]; fixes: Fixes } | { ok: false; problem: Problem };

/**
 * Every outline a mirror could be cut from, largest first, or what is wrong
 * with the file. On the way: small gaps are closed, specks left aside and
 * counted, loops inside another (a hole, a pattern) ignored since the glass
 * is cut along the outside only, and shapes that cross themselves left out
 * when another can be used. With several outlines the client picks one.
 */
export function readOutlines(contours: Contour[]): Outlines {
  const usable = contours.filter((c) => c.pts.length > 1 && c.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
  if (!usable.length) return { ok: false, problem: { code: "empty" } };
  const loops = chain(usable);
  const b = bounds(loops.flatMap((l) => l.pts));
  if (b.w <= 0 || b.h <= 0) return { ok: false, problem: { code: "empty" } };
  const size = Math.max(b.w, b.h);
  const real = loops.filter((l) => { const lb = bounds(l.pts); return Math.max(lb.w, lb.h) > size * SPECK; });
  const bridged = join(real.filter((l) => !l.closed).map((l) => l.pts), size * GAP, size * 1e-3);
  const open = bridged.loops.filter((l) => !l.closed);
  if (open.length) return { ok: false, problem: { code: "open", detail: open.length } };
  const closed = [...real.filter((l) => l.closed), ...bridged.loops].filter((l) => l.pts.length >= 3 && Math.abs(signedArea(l.pts)) > 0);
  if (!closed.length) return { ok: false, problem: { code: "empty" } };
  const area = (l: Contour) => Math.abs(signedArea(l.pts));
  // the outer loops: those not inside any other
  const outer = closed.filter((l, i) => !closed.some((o, j) => j !== i && area(o) > area(l) && inside(l.pts[0], o.pts))).sort((a, c) => area(c) - area(a));
  const clean = outer.filter((l) => !selfCrosses(l.pts));
  if (!clean.length) return { ok: false, problem: { code: "crossing" } };
  return { ok: true, outlines: clean.map((l) => l.pts), fixes: { gaps: bridged.gaps, specks: loops.length - real.length } };
}

/** The one outer outline of a design, or what is wrong with it (several shapes count as a problem here). */
export function outerContour(contours: Contour[]): { ok: true; pts: Pt[] } | { ok: false; problem: Problem } {
  const r = readOutlines(contours);
  if (!r.ok) return r;
  if (r.outlines.length > 1) return { ok: false, problem: { code: "pieces", detail: r.outlines.length } };
  return { ok: true, pts: r.outlines[0] };
}

// ── simplify, size, check ───────────────────────────────────

/** Visvalingam: drop the corner that changes the area least, until `max` are left. */
export function simplify(pts: Pt[], max = MAX_POINTS): Pt[] {
  let ring = [...pts];
  // drop points that sit on a straight line first, whatever the count
  const tri = (a: Pt, b: Pt, c: Pt) => Math.abs(cross(a, b, c)) / 2;
  const scaleArea = (() => { const b = bounds(ring); return b.w * b.h; })();
  ring = ring.filter((p, i) => tri(ring[(i - 1 + ring.length) % ring.length], p, ring[(i + 1) % ring.length]) > scaleArea * 1e-9);
  while (ring.length > max) {
    let best = 0, least = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = tri(ring[(i - 1 + ring.length) % ring.length], ring[i], ring[(i + 1) % ring.length]);
      if (a < least) { least = a; best = i; }
    }
    ring.splice(best, 1);
  }
  return ring;
}

/** Places `pts` as `ref` is placed when scaled `widthMm` wide and centred (not rounded). */
function scaled(pts: Pt[], ref: Pt[], widthMm: number): Pt[] {
  const b = bounds(ref);
  const k = widthMm / b.w;
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return pts.map(([x, y]) => [(x - cx) * k, (y - cy) * k] as Pt);
}

/** Scales an outline so it is `widthMm` wide, centred, in whole millimetres, clockwise like the other shapes. */
export function toMillimetres(pts: Pt[], widthMm: number): Pt[] {
  let mm = scaled(pts, pts, widthMm).map(([x, y]) => [Math.round(x) || 0, Math.round(y) || 0] as Pt);
  // two corners rounded onto the same millimetre become one
  mm = mm.filter((p, i) => { const q = mm[(i + 1) % mm.length]; return p[0] !== q[0] || p[1] !== q[1]; });
  // y down: clockwise on screen is a positive area, like lib/sketch.ts's shapes
  if (signedArea(mm) < 0) mm.reverse();
  // start at the top, like the other shapes
  let top = 0;
  for (let i = 1; i < mm.length; i++) if (mm[i][1] < mm[top][1] || (mm[i][1] === mm[top][1] && Math.abs(mm[i][0]) < Math.abs(mm[top][0]))) top = i;
  return [...mm.slice(top), ...mm.slice(0, top)];
}

/** Height over width of a kept design. */
export function aspectOf(shape: CustomShape) {
  const b = bounds(shape.mm);
  return b.h / b.w;
}

/**
 * The tightest inside curve of an outline, in mm, for an outline `widthMm`
 * wide: at each corner that turns inward, the largest round that touches
 * both neighbouring edges at their middles (a curve drawn as short
 * segments reads as its own radius; a sharp corner between long edges is
 * rounded by the bit by a hair and is not counted).
 */
export function tightestInside(mm: Pt[], widthMm: number): number {
  return Math.min(Infinity, ...insideRadii(mm, widthMm));
}

/** The inside radius at each corner, as `tightestInside` measures it; Infinity where the corner turns outward. */
function insideRadii(mm: Pt[], widthMm: number): number[] {
  const b = bounds(mm);
  const k = widthMm / b.w;
  const pts = mm.map(([x, y]) => [x * k, y * k] as Pt);
  const sign = Math.sign(signedArea(pts));
  return pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], c = pts[(i + 1) % pts.length];
    const turn = cross(a, p, c);
    // in a clockwise (y-down positive) outline, an inward corner turns the other way
    if (Math.sign(turn) !== -sign || turn === 0) return Infinity;
    const u: Pt = [p[0] - a[0], p[1] - a[1]], v: Pt = [c[0] - p[0], c[1] - p[1]];
    const lu = Math.hypot(...u), lv = Math.hypot(...v);
    const theta = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv))));
    if (theta < 1e-6) return Infinity;
    return Math.min(lu, lv) / 2 / Math.tan(theta / 2);
  });
}

/**
 * Fills the inside curves too tight for the bit, as the bit would leave
 * them: the tightest inward corner is dropped, which fills its notch, then
 * the next, until the bit reaches every one. A drop that would make the
 * outline cross itself is skipped. Only corners are removed, so the outline
 * stays in whole millimetres and its outer size does not change (an extreme
 * point never turns inward). `smoothed` holds, for each place that changed,
 * the outline as it was there, from kept corner to kept corner, to show it.
 */
export function smoothInside(mm: Pt[], widthMm: number): { mm: Pt[]; smoothed: Pt[][] } {
  let kept = mm.map((_, i) => i);
  for (;;) {
    const r = insideRadii(kept.map((i) => mm[i]), widthMm);
    const tight = r.map((v, j) => [v, j]).filter(([v]) => v < BIT_RADIUS_MM).sort((a, c) => a[0] - c[0]).map(([, j]) => j);
    const drop = kept.length > 3 ? tight.find((j) => !selfCrosses(kept.filter((_, k) => k !== j).map((i) => mm[i]))) : undefined;
    if (drop === undefined) break;
    kept = kept.filter((_, k) => k !== drop);
  }
  if (kept.length === mm.length) return { mm, smoothed: [] };
  const n = mm.length, on = new Set(kept);
  const smoothed: Pt[][] = [];
  // each run of dropped corners, from the kept corner before it to the one after
  for (const s of kept) {
    if (on.has((s + 1) % n)) continue;
    const run: Pt[] = [mm[s]];
    for (let i = (s + 1) % n; ; i = (i + 1) % n) { run.push(mm[i]); if (on.has(i)) break; }
    smoothed.push(run);
  }
  return { mm: kept.map((i) => mm[i]), smoothed };
}

/** The narrowest and widest a design can be made, in cm, within the size limits and the bit's reach. */
export function widthRange(shape: CustomShape, limits: Limits): [number, number] {
  const aspect = aspectOf(shape);
  const r1 = tightestInside(shape.mm, 1000); // mm, at one metre wide
  // the radius grows with the size: the narrowest width where the bit fits every inside curve
  const forBit = Number.isFinite(r1) ? Math.ceil((BIT_RADIUS_MM / r1) * 100) : 0;
  const lo = Math.max(limits.width[0], limits.height[0] / aspect, forBit);
  const hi = Math.min(limits.width[1], limits.height[1] / aspect);
  return [Math.ceil(lo), Math.floor(hi)];
}

/** why the width was changed from the one asked for: to fit the size limits */
export type Widened = "size" | null;
export type Imported =
  | { ok: true; shape: CustomShape; width: number; widened: Widened; smoothed: Pt[][]; read: Pt[] }
  | { ok: false; problem: Problem };

/**
 * From one outline to a kept design at the chosen width (cm), or the reason
 * it cannot be made. The width is moved into the size limits when it must
 * be; inside curves too tight for the bit are smoothed at that width rather
 * than the design being made larger. `read` is the outline as read, placed
 * like the kept one, for the preview.
 */
export function shapeFrom(pts: Pt[], wantWidth: number, limits: Limits): Imported {
  // simplified on the shape itself, then put in millimetres at the chosen width
  const few = simplify(pts, MAX_POINTS);
  if (few.length < 3) return { ok: false, problem: { code: "empty" } };
  const aspect = aspectOf({ mm: toMillimetres(few, 1000) });
  const lo = Math.ceil(Math.max(limits.width[0], limits.height[0] / aspect));
  const hi = Math.floor(Math.min(limits.width[1], limits.height[1] / aspect));
  if (lo > hi) return { ok: false, problem: { code: "size", detail: Math.round(aspect * 100) / 100 } };
  const want = Math.round(wantWidth);
  const width = Math.max(lo, Math.min(hi, want));
  const raw = toMillimetres(few, width * 10);
  if (raw.length < 3 || selfCrosses(raw)) return { ok: false, problem: { code: "crossing" } };
  const { mm, smoothed } = smoothInside(raw, width * 10);
  const left = tightestInside(mm, width * 10);
  if (left < BIT_RADIUS_MM) return { ok: false, problem: { code: "radius", detail: Math.round(left * 10) / 10 } };
  return { ok: true, shape: { mm }, width, widened: width !== want ? "size" : null, smoothed, read: scaled(pts, few, width * 10) };
}

/** From a file's contours to a kept design, when the file holds one shape. */
export function makeShape(contours: Contour[], wantWidth: number, limits: Limits): Imported {
  const outer = outerContour(contours);
  return outer.ok ? shapeFrom(outer.pts, wantWidth, limits) : outer;
}

// ── the link ────────────────────────────────────────────────

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Corners in mm as signed 16-bit pairs, base64url, no padding. */
export function encodeShape(shape: CustomShape): string {
  const bytes: number[] = [];
  for (const [x, y] of shape.mm) for (const v of [x, y]) { const u = v & 0xffff; bytes.push(u & 0xff, u >> 8); }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2;
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

/** Reads a design from the link, or null when it is not a usable one. */
export function decodeShape(text: string | null): CustomShape | null {
  if (!text || text.length > 400 || /[^A-Za-z0-9_-]/.test(text)) return null;
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 4) {
    const chunk = text.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) n = (n << 6) | (k < chunk.length ? B64.indexOf(chunk[k]) : 0);
    bytes.push((n >> 16) & 0xff);
    if (chunk.length > 2) bytes.push((n >> 8) & 0xff);
    if (chunk.length > 3) bytes.push(n & 0xff);
  }
  if (bytes.length % 4 !== 0) return null;
  const mm: Pt[] = [];
  for (let i = 0; i < bytes.length; i += 4) {
    const s = (lo: number, hi: number) => { const u = lo | (hi << 8); return u >= 0x8000 ? u - 0x10000 : u; };
    mm.push([s(bytes[i], bytes[i + 1]), s(bytes[i + 2], bytes[i + 3])]);
  }
  if (mm.length < 3 || mm.length > MAX_POINTS) return null;
  const b = bounds(mm);
  if (b.w < 10 || b.h < 10 || Math.abs(signedArea(mm)) < 1 || selfCrosses(mm)) return null;
  return { mm };
}

/** a corner turning more than this (radians) is a real corner: kept sharp, its edges straight */
const SHARP = (40 * Math.PI) / 180;

/**
 * The design as an outline for the 3D view, the measures and the workshop:
 * `n` points, the given size in metres (y down, like lib/sketch.ts). The kept
 * corners are only 48, so a curve would show as facets: between gentle
 * corners the outline is a smooth curve through them, while a sharp corner
 * stays sharp, with straight edges either side.
 */
export function customPoints(shape: CustomShape, w: number, h: number, n: number): Pt[] {
  const b = bounds(shape.mm);
  const p = shape.mm.map(([x, y]) => [((x - b.x0) / b.w - 0.5) * w, ((y - b.y0) / b.h - 0.5) * h] as Pt);
  const m = p.length;
  if (n <= m) return p;
  const at = (i: number) => p[((i % m) + m) % m];
  const unit = (a: Pt, c: Pt): Pt => { const d = dist(a, c) || 1; return [(c[0] - a[0]) / d, (c[1] - a[1]) / d]; };
  // how sharply the outline turns at each corner
  const sharp = p.map((_, i) => {
    const u = unit(at(i - 1), at(i)), v = unit(at(i), at(i + 1));
    return Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) > SHARP;
  });
  // the direction the curve leaves a gentle corner: halfway between its two edges
  const tangent = (i: number): Pt => { const u = unit(at(i - 1), at(i)), v = unit(at(i), at(i + 1)); return unit([0, 0], [u[0] + v[0], u[1] + v[1]]); };
  // more points along the longer edges, every corner kept
  const lens = p.map((q, i) => dist(q, at(i + 1)));
  const total = lens.reduce((a, c) => a + c, 0) || 1;
  const extra = n - m;
  const share = lens.map((l) => (l / total) * extra);
  const counts = share.map(Math.floor);
  let left = extra - counts.reduce((a, c) => a + c, 0);
  share.map((v, i) => [v - counts[i], i]).sort((a, c) => c[0] - a[0]).forEach(([, i]) => { if (left-- > 0) counts[i]++; });
  const out: Pt[] = [];
  for (let i = 0; i < m; i++) {
    const a = p[i], c = at(i + 1), len = lens[i];
    const edge = unit(a, c);
    // a sharp end leaves along the edge itself, so the edge is straight there
    const ta = sharp[i] ? edge : tangent(i), tc = sharp[(i + 1) % m] ? edge : tangent(i + 1);
    for (let k = 0; k <= counts[i]; k++) {
      const t = k / (counts[i] + 1), t2 = t * t, t3 = t2 * t;
      // cubic Hermite, tangents as long as the edge
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      out.push([
        h00 * a[0] + h10 * ta[0] * len + h01 * c[0] + h11 * tc[0] * len,
        h00 * a[1] + h10 * ta[1] * len + h01 * c[1] + h11 * tc[1] * len,
      ]);
    }
  }
  return out;
}

/** What to read in a file: by its name, then by a look at what is in it. */
export function readDesign(name: string, text: string): Contour[] | null {
  const n = name.toLowerCase();
  if (n.endsWith(".svg") || /<svg[\s>]/i.test(text.slice(0, 2000))) return parseSvg(text);
  if (n.endsWith(".dxf") || /^\s*0\s*\r?\n\s*SECTION/.test(text)) return parseDxf(text);
  return null;
}
