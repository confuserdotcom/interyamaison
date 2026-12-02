/**
 * Read-only checks on the files a client sends: how big the piece is, in what
 * units, what the drawing holds, and what will need fixing before cutting.
 * Nothing here runs or converts a file for the machine: it only reads it.
 */
import type { FileKind } from "./files";

/** a standard panel, 244 × 122 cm: the largest piece the atelier cuts in one go */
export const BED_MM = { w: 2440, h: 1220 } as const;

export type Warning =
  | "too_big" | "tiny" | "empty" | "no_units" | "px_units" | "open_contours"
  | "text" | "blocks" | "raster" | "script" | "unreadable";

export type Checks = {
  w_mm?: number; h_mm?: number; units?: string;
  /** closed and open shapes the drawing holds */
  shapes?: number; open?: number;
  counts?: Record<string, number>;
  pages?: number;
  warnings: Warning[];
};

/** what each warning means, for the atelier */
export const WARNING_FR: Record<Warning, string> = {
  too_big: `Plus grand qu'un panneau de ${BED_MM.w / 10} × ${BED_MM.h / 10} cm : à découper en plusieurs pièces.`,
  tiny: "Très petit (moins de 5 mm) : l'échelle est peut-être fausse.",
  empty: "Aucune forme à découper dans le fichier.",
  no_units: "Le fichier ne dit pas son unité : lu en millimètres, à confirmer avec le client.",
  px_units: "Taille en pixels : la taille réelle est à confirmer avec le client.",
  open_contours: "Des contours ne sont pas fermés : à refermer avant la découpe.",
  text: "Du texte n'est pas vectorisé : à convertir en contours.",
  blocks: "Des blocs ne sont pas éclatés : à décomposer avant la découpe.",
  raster: "Une image est collée dans le dessin : elle ne se découpe pas.",
  script: "Le fichier contient du code : il n'est jamais ouvert tel quel, seulement lu.",
  unreadable: "Le fichier n'a pas pu être lu.",
};

type Pt = [number, number];
type Shape = { pts: Pt[]; closed: boolean };

const round = (x: number) => Math.round(x * 10) / 10;

// ---- DXF ------------------------------------------------------------------------------------

/** INSUNITS codes to millimetres; 0 (none) is read as millimetres, with a warning */
const UNIT_MM: Record<number, [number, string]> = { 1: [25.4, "in"], 2: [304.8, "ft"], 4: [1, "mm"], 5: [10, "cm"], 6: [1000, "m"] };

function pairs(text: string): [number, string][] {
  const lines = text.split(/\r?\n/);
  const out: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i].trim());
    if (!Number.isInteger(code)) break;
    out.push([code, lines[i + 1].trim()]);
  }
  return out;
}

const SEG = 16;
function arcPts(cx: number, cy: number, r: number, a0: number, a1: number): Pt[] {
  let sweep = a1 - a0;
  while (sweep <= 0) sweep += Math.PI * 2;
  const n = Math.max(2, Math.ceil((SEG * sweep) / (Math.PI * 2)) + 1);
  return Array.from({ length: n }, (_, k) => {
    const a = a0 + (sweep * k) / (n - 1);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt;
  });
}

/** a polyline vertex list with bulges (arcs between vertices) as points */
function bulged(vs: { p: Pt; b: number }[], closed: boolean): Pt[] {
  const out: Pt[] = [];
  const n = vs.length;
  for (let i = 0; i < n; i++) {
    const { p, b } = vs[i];
    out.push(p);
    const last = i === n - 1;
    if (!b || (last && !closed)) continue;
    const q = vs[(i + 1) % n].p;
    // bulge = tan(θ/4); centre and radius from the chord
    const th = 4 * Math.atan(b);
    const dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy);
    if (!c) continue;
    const r = c / (2 * Math.sin(th / 2));
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    const h = r * Math.cos(th / 2);
    const cx = mx - (h * dy) / c, cy = my + (h * dx) / c;
    const a0 = Math.atan2(p[1] - cy, p[0] - cx), a1 = Math.atan2(q[1] - cy, q[0] - cx);
    const pts = b > 0 ? arcPts(cx, cy, Math.abs(r), a0, a1) : arcPts(cx, cy, Math.abs(r), a1, a0).reverse();
    out.push(...pts.slice(1, -1));
  }
  return out;
}

const num = (e: [number, string][], code: number, d = 0) => {
  const x = e.find(([c]) => c === code);
  return x ? Number(x[1]) || 0 : d;
};
const all = (e: [number, string][], code: number) => e.filter(([c]) => c === code).map(([, v]) => Number(v) || 0);

export type DxfRead = { shapes: Shape[]; counts: Record<string, number>; scale: number; units: string | null; text: boolean; blocks: boolean };

export function readDxf(text: string): DxfRead {
  const ps = pairs(text);
  let units: number | null = null;
  const counts: Record<string, number> = {};
  const shapes: Shape[] = [];
  let txt = false, blocks = false;

  // header: $INSUNITS
  for (let i = 0; i < ps.length - 1; i++) {
    if (ps[i][0] === 9 && ps[i][1] === "$INSUNITS" && ps[i + 1][0] === 70) { units = Number(ps[i + 1][1]); break; }
  }

  // entities: from "2 ENTITIES" to the next "0 ENDSEC"
  const start = ps.findIndex(([c, v], i) => c === 2 && v === "ENTITIES" && ps[i - 1]?.[1] === "SECTION");
  if (start >= 0) {
    const ents: { type: string; e: [number, string][] }[] = [];
    for (let i = start + 1; i < ps.length; i++) {
      const [c, v] = ps[i];
      if (c !== 0) { ents.at(-1)?.e.push(ps[i]); continue; }
      if (v === "ENDSEC") break;
      ents.push({ type: v, e: [] });
    }
    let poly: { closed: boolean; vs: { p: Pt; b: number }[] } | null = null;
    for (const { type, e } of ents) {
      if (type === "VERTEX" && poly) { poly.vs.push({ p: [num(e, 10), num(e, 20)], b: num(e, 42) }); continue; }
      if (type === "SEQEND") {
        if (poly) shapes.push({ pts: bulged(poly.vs, poly.closed), closed: poly.closed });
        poly = null;
        continue;
      }
      counts[type] = (counts[type] ?? 0) + 1;
      switch (type) {
        case "LINE":
          shapes.push({ pts: [[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)]], closed: false });
          break;
        case "LWPOLYLINE": {
          const xs = all(e, 10), ys = all(e, 20);
          // a bulge (42) belongs to the vertex before it
          const vs: { p: Pt; b: number }[] = [];
          for (const [c, v] of e) {
            if (c === 10) vs.push({ p: [Number(v) || 0, ys[vs.length] ?? 0], b: 0 });
            else if (c === 42 && vs.length) vs[vs.length - 1].b = Number(v) || 0;
          }
          if (xs.length) shapes.push({ pts: bulged(vs, (num(e, 70) & 1) === 1), closed: (num(e, 70) & 1) === 1 });
          break;
        }
        case "POLYLINE":
          poly = { closed: (num(e, 70) & 1) === 1, vs: [] };
          break;
        case "CIRCLE": {
          const r = num(e, 40);
          shapes.push({ pts: arcPts(num(e, 10), num(e, 20), r, 0, Math.PI * 2), closed: true });
          break;
        }
        case "ARC": {
          const rad = (d: number) => (d * Math.PI) / 180;
          shapes.push({ pts: arcPts(num(e, 10), num(e, 20), num(e, 40), rad(num(e, 50)), rad(num(e, 51))), closed: false });
          break;
        }
        case "ELLIPSE": {
          const cx = num(e, 10), cy = num(e, 20), mx = num(e, 11), my = num(e, 21), k = num(e, 40, 1);
          const t0 = num(e, 41, 0), t1 = num(e, 42, Math.PI * 2);
          const full = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6 || (t0 === 0 && t1 === 0);
          const sweep = full ? Math.PI * 2 : (((t1 - t0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2;
          const n = SEG * 2 + 1;
          const pts = Array.from({ length: n }, (_, j) => {
            const t = t0 + (sweep * j) / (n - 1);
            return [cx + mx * Math.cos(t) - k * my * Math.sin(t), cy + my * Math.cos(t) + k * mx * Math.sin(t)] as Pt;
          });
          shapes.push({ pts, closed: full });
          break;
        }
        case "SPLINE": {
          // fit points when there are some, else the control polygon: close enough for a size and a sketch
          const fx = all(e, 11), fy = all(e, 21), cx = all(e, 10), cy = all(e, 20);
          const [xs, ys] = fx.length >= 2 ? [fx, fy] : [cx, cy];
          const closed = (num(e, 70) & 1) === 1;
          if (xs.length >= 2) shapes.push({ pts: xs.map((x, j) => [x, ys[j] ?? 0] as Pt), closed });
          break;
        }
        case "TEXT": case "MTEXT": txt = true; break;
        case "INSERT": blocks = true; break;
      }
    }
  }
  const u = units != null ? UNIT_MM[units] : undefined;
  return { shapes, counts, scale: u?.[0] ?? 1, units: u?.[1] ?? null, text: txt, blocks };
}

/** ends of open shapes that no other end meets: each open contour has two */
function openEnds(shapes: Shape[], tol: number): number {
  const ends: Pt[] = [];
  for (const s of shapes) {
    if (s.closed || s.pts.length < 2) continue;
    const a = s.pts[0], b = s.pts[s.pts.length - 1];
    // an "open" shape whose ends meet is closed
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol) continue;
    ends.push(a, b);
  }
  const cell = (x: number) => Math.floor(x / tol);
  const grid = new Map<string, number[]>();
  ends.forEach((p, i) => {
    const k = `${cell(p[0])},${cell(p[1])}`;
    grid.set(k, [...(grid.get(k) ?? []), i]);
  });
  let lonely = 0;
  ends.forEach((p, i) => {
    let met = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of grid.get(`${cell(p[0]) + dx},${cell(p[1]) + dy}`) ?? []) {
        if (j !== i && Math.hypot(ends[j][0] - p[0], ends[j][1] - p[1]) <= tol) met++;
      }
    }
    if (met % 2 === 0) lonely++;
  });
  return lonely;
}

function bbox(shapes: Shape[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of shapes) for (const [x, y] of s.pts) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

function sizeWarnings(w: number, h: number, out: Warning[]) {
  const fits = (w <= BED_MM.w && h <= BED_MM.h) || (w <= BED_MM.h && h <= BED_MM.w);
  if (!fits) out.push("too_big");
  if (Math.max(w, h) < 5) out.push("tiny");
}

export function dxfChecks(text: string): Checks {
  const d = readDxf(text);
  const warnings: Warning[] = [];
  const b = bbox(d.shapes);
  if (!b) {
    if (d.text) warnings.push("text");
    if (d.blocks) warnings.push("blocks");
    return { counts: d.counts, shapes: 0, units: d.units ?? undefined, warnings: ["empty", ...warnings] };
  }
  const w = (b.x1 - b.x0) * d.scale, h = (b.y1 - b.y0) * d.scale;
  if (!d.units) warnings.push("no_units");
  sizeWarnings(w, h, warnings);
  const tol = Math.max(Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1e-5, 1e-3);
  const open = Math.ceil(openEnds(d.shapes, tol) / 2);
  if (open) warnings.push("open_contours");
  if (d.text) warnings.push("text");
  if (d.blocks) warnings.push("blocks");
  return { w_mm: round(w), h_mm: round(h), units: d.units ?? "mm", shapes: d.shapes.length, open, counts: d.counts, warnings };
}

/** the drawing as one SVG path, in millimetres, y up as in the file; capped so a huge file stays light */
export function dxfPreview(text: string, maxPts = 40000): { viewBox: string; d: string } | null {
  const r = readDxf(text);
  const b = bbox(r.shapes);
  if (!b) return null;
  const s = r.scale;
  const f = (x: number) => String(Math.round(x * s * 100) / 100);
  let left = maxPts;
  const parts: string[] = [];
  for (const sh of r.shapes) {
    if (left <= 0) break;
    const pts = sh.pts.slice(0, left);
    left -= pts.length;
    parts.push(`M${pts.map(([x, y]) => `${f(x - b.x0)} ${f(b.y1 - y)}`).join("L")}${sh.closed ? "Z" : ""}`);
  }
  const w = (b.x1 - b.x0) * s, h = (b.y1 - b.y0) * s;
  const pad = Math.max(w, h) * 0.02 || 1;
  return { viewBox: `${round(-pad)} ${round(-pad)} ${round(w + 2 * pad)} ${round(h + 2 * pad)}`, d: parts.join("") };
}

// ---- SVG ------------------------------------------------------------------------------------

const SVG_UNIT_MM: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96, "": 25.4 / 96 };

function length(v: string | undefined): { mm: number; px: boolean } | null {
  const m = v ? /^\s*([0-9.]+(?:e[+-]?\d+)?)\s*(mm|cm|in|pt|pc|px|)\s*$/i.exec(v) : null;
  if (!m) return null;
  const u = m[2].toLowerCase();
  return { mm: Number(m[1]) * SVG_UNIT_MM[u], px: u === "px" || u === "" };
}

const attr = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1];

export function svgChecks(text: string): Checks {
  const warnings: Warning[] = [];
  const root = /<svg\b[^>]*>/i.exec(text)?.[0];
  if (!root) return { warnings: ["unreadable"] };
  const counts: Record<string, number> = {};
  for (const m of text.matchAll(/<(path|rect|circle|ellipse|line|polyline|polygon|text|image|script|foreignObject)\b/gi)) {
    const k = m[1].toLowerCase();
    counts[k] = (counts[k] ?? 0) + 1;
  }
  const shapes = ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"].reduce((n, k) => n + (counts[k] ?? 0), 0);
  let w = length(attr(root, "width")), h = length(attr(root, "height"));
  if (!w || !h) {
    const vb = attr(root, "viewBox")?.trim().split(/[\s,]+/).map(Number);
    if (vb?.length === 4 && vb.every(Number.isFinite)) { w = { mm: vb[2] * SVG_UNIT_MM.px, px: true }; h = { mm: vb[3] * SVG_UNIT_MM.px, px: true }; }
  }
  if (!shapes) warnings.push("empty");
  if (w && h) {
    if (w.px || h.px) warnings.push("px_units");
    sizeWarnings(w.mm, h.mm, warnings);
  }
  if (counts.text) warnings.push("text");
  if (counts.image) warnings.push("raster");
  if (counts.script || counts.foreignobject) warnings.push("script");
  const units = w ? (w.px ? "px" : (/(mm|cm|in|pt|pc)\s*$/i.exec(attr(root, "width") ?? "")?.[1]?.toLowerCase() ?? "px")) : undefined;
  return { ...(w && h ? { w_mm: round(w.mm), h_mm: round(h.mm) } : {}), units, shapes, counts, warnings };
}

// ---- PDF ------------------------------------------------------------------------------------

export function pdfChecks(b: Uint8Array): Checks {
  // page objects, read from the raw bytes; compressed object streams may hide some
  const s = new TextDecoder("latin1").decode(b);
  const pages = (s.match(/\/Type\s*\/Page(?![a-z])/g) ?? []).length;
  return pages ? { pages, warnings: [] } : { warnings: [] };
}

/** the checks for one file, by kind; images have none beyond their type */
export function checksFor(kind: FileKind, bytes: Uint8Array): Checks | null {
  try {
    const text = () => new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
    if (kind === "dxf") return dxfChecks(text());
    if (kind === "svg") return svgChecks(text());
    if (kind === "pdf") return pdfChecks(bytes);
    return null;
  } catch {
    return { warnings: ["unreadable"] };
  }
}
