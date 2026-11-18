// Interya logo, rebuilt as vector from the atelier's 3D logo.
// One geometry, every variant. Run: node build.mjs <outDir>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, "svg");
mkdirSync(out, { recursive: true });
const tag = JSON.parse(readFileSync(join(here, "tagline.json"), "utf8")).sep;

/* ── the mark (units: the 1600 px grid of the original) ── */
const G = 14; // gap that separates overlapping pieces
const circle = (cx, cy, r) => `M${cx - r},${cy}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`;

const ARCH = { d: "M384.5,780V276A156.5,156.5 0 0 1 697.5,276V735", w: 49 };
const BAR = "M360,735H880V780H360Z";
const D_OUT = "M880,225H1330V580A200,200 0 0 1 1130,780H880Z";
const D_SLOT = "M935,270H993V735H935Z";
const D_WIN = "M1038,270H1285V585A150,150 0 0 1 1135,735H1038Z";
const DOME = circle(735, 445, 150);
const RING = { cx: 826, cy: 600, r: 158, w: 38 };
const DISK = circle(385, 440, 135);
// lattice: an upper-left quarter ellipse filled with a grid, inside the arch
const LAT = { cx: 690, cy: 735, rx: 282, ry: 476, cell: 47, w: 9, edge: 13 };
const LAT_REGION = `M${LAT.cx - LAT.rx},${LAT.cy}A${LAT.rx},${LAT.ry} 0 0 1 ${LAT.cx},${LAT.cy - LAT.ry}V${LAT.cy}Z`;
const LAT_EDGE = `M${LAT.cx - LAT.rx},${LAT.cy}A${LAT.rx},${LAT.ry} 0 0 1 ${LAT.cx},${LAT.cy - LAT.ry}`;
const latLines = () => {
  const l = [];
  for (let x = LAT.cx - LAT.cell; x > LAT.cx - LAT.rx; x -= LAT.cell) l.push(`M${x},${LAT.cy}V${LAT.cy - LAT.ry}`);
  for (let y = LAT.cy - LAT.cell; y > LAT.cy - LAT.ry; y -= LAT.cell) l.push(`M${LAT.cx},${y}H${LAT.cx - LAT.rx}`);
  return l;
};

/* each layer: how it draws, and its silhouette for knocking gaps in what is behind */
const layers = [
  { id: "dome", draw: (c) => `<path d="${DOME}" fill="${c}"/>`, sil: (g) => `<path d="${DOME}" stroke-width="${2 * g}"/>` },
  {
    id: "lattice",
    draw: (c) => `<g clip-path="url(#lat-clip)" stroke="${c}" stroke-width="${LAT.w}" fill="none">${latLines().map((d) => `<path d="${d}"/>`).join("")}</g><path d="${LAT_EDGE}" stroke="${c}" stroke-width="${LAT.edge}" fill="none"/>`,
    sil: (g) => `<path d="${LAT_REGION}" stroke-width="${2 * g}"/>`,
  },
  {
    id: "frame",
    draw: (c) => `<path d="${ARCH.d}" stroke="${c}" stroke-width="${ARCH.w}" fill="none"/><path d="${BAR}" fill="${c}"/><path d="${D_OUT}${D_SLOT}${D_WIN}" fill="${c}" fill-rule="evenodd"/>`,
    sil: (g) => `<path d="${ARCH.d}" stroke-width="${ARCH.w + 2 * g}" fill="none"/><path d="${BAR}" stroke-width="${2 * g}"/><path d="${D_OUT}${D_SLOT}${D_WIN}" fill-rule="evenodd" stroke-width="${2 * g}"/>`,
  },
  { id: "ring", draw: (c) => `<circle cx="${RING.cx}" cy="${RING.cy}" r="${RING.r}" stroke="${c}" stroke-width="${RING.w}" fill="none"/>`, sil: (g) => `<circle cx="${RING.cx}" cy="${RING.cy}" r="${RING.r + RING.w / 2 + g}"/>` },
  { id: "disk", draw: (c) => `<path d="${DISK}" fill="${c}"/>`, sil: (g) => `<path d="${DISK}" stroke-width="${2 * g}"/>` },
];

const markDefs = (p) => `
  <clipPath id="${p}lat-clip"><path d="${LAT_REGION}"/></clipPath>
  ${layers.map((L, i) => {
    const front = layers.slice(i + 1);
    if (!front.length) return "";
    return `<mask id="${p}m-${L.id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="1600"><rect width="1600" height="1600" fill="#fff"/><g fill="#000" stroke="#000">${front.map((F) => F.sil(G)).join("")}</g></mask>`;
  }).join("")}`;

const markBody = (c, p) =>
  layers.map((L, i) => {
    const m = i < layers.length - 1 ? ` mask="url(#${p}m-${L.id})"` : "";
    return `<g class="piece piece-${L.id}"${m}>${L.draw(c).replaceAll("url(#lat-clip)", `url(#${p}lat-clip)`)}</g>`;
  }).join("");

const MARK_BOX = { x: 236, y: 81, w: 1108, h: 713 };

/* ── the wordmark: monoline letters, stroke 56, cap height 195 ── */
const S = 47, H = 188, i = S / 2, r = 44;
const glyphs = {
  I: { w: 47, d: [`M${i},0V${H}`] },
  N: { w: 158, d: (w = 158) => [`M${i},${H}V${i + r}A${r},${r} 0 0 1 ${i + r},${i}H${w - i - r}A${r},${r} 0 0 1 ${w - i},${i + r}V${H}`] },
  T: { w: 160, d: (w = 160) => [`M0,${i}H${w}`, `M${w / 2},${i}V${H}`] },
  E: { w: 136, d: (w = 136) => [`M${w},${i}H${i + r}A${r},${r} 0 0 0 ${i},${i + r}V${H - i - r}A${r},${r} 0 0 0 ${i + r},${H - i}H${w}`, `M${i},${H / 2}H${w - 14}`] },
  R: { w: 150, d: (w = 150) => [`M${i},${H}V${i}H${w - i - r}A${r},${r} 0 0 1 ${w - i},${i + r}V${70}A${r},${r} 0 0 1 ${w - i - r},${114}H${i}`, `M${w - i - 30},${114}C${w - i},${114} ${w - i},${132} ${w - i},${150}V${H}`] },
  Y: { w: 150, d: (w = 150) => [`M${i},0V${70}A${r},${r} 0 0 0 ${i + r},${114}H${w - i - r}A${r},${r} 0 0 0 ${w - i},${70}V0`, `M${w - i},${70}V${H - i - r}A${r},${r} 0 0 1 ${w - i - r},${H - i}H${i + 6}`] },
  A: { w: 160, d: (w = 160) => [`M${i},${H}V${i + r}A${r},${r} 0 0 1 ${i + r},${i}H${w - i - r}A${r},${r} 0 0 1 ${w - i},${i + r}V${H}`, `M${i},${114}H${w - i}`] },
};
const TRACK = 34;
const word = "INTERYA".split("");
const WORD_W = word.reduce((a, ch) => a + glyphs[ch].w, 0) + TRACK * (word.length - 1);
const wordPaths = (x0, y0) => {
  let x = x0;
  const out = [];
  for (const ch of word) {
    const g = glyphs[ch];
    const ds = typeof g.d === "function" ? g.d() : g.d;
    out.push(`<g transform="translate(${x},${y0})">${ds.map((d) => `<path d="${d}"/>`).join("")}</g>`);
    x += g.w + TRACK;
  }
  return out.join("");
};
const wordGroup = (c, x0, y0) => `<g class="word" fill="none" stroke="${c}" stroke-width="${S}" stroke-linejoin="round">${wordPaths(x0, y0)}</g>`;

/* ── tagline (Cormorant Garamond 500, as outlines) ── */
const TAG_W = tag.x2 - tag.x1;
const tagGroup = (c, cx, baseline, scale = 1) =>
  `<g class="tagline"><path transform="translate(${cx - (TAG_W * scale) / 2 - tag.x1 * scale},${baseline}) scale(${scale})" d="${tag.d}" fill="${c}"/></g>`;

/* ── lockups ── */
const CX = MARK_BOX.x + MARK_BOX.w / 2;
const svg = (vb, body, defs = "", extra = "", title = "Interya") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${title}"${extra}><title>${title}</title><defs>${defs}</defs>${body}</svg>\n`;

const lockups = {
  // mark over wordmark over tagline, like the original
  stacked: (c, bg, p = "") => {
    const wy = 878, ty = 1170;
    const pad = 70, x0 = Math.min(MARK_BOX.x, CX - WORD_W / 2, CX - TAG_W / 2) - pad;
    const x1 = Math.max(MARK_BOX.x + MARK_BOX.w, CX + WORD_W / 2, CX + TAG_W / 2) + pad;
    const y0 = MARK_BOX.y - pad, y1 = ty + 20 + pad;
    return svg(`${x0} ${y0} ${x1 - x0} ${y1 - y0}`,
      `${bg ? `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${bg}"/>` : ""}${markBody(c, p)}${wordGroup(c, CX - WORD_W / 2, wy)}${tagGroup(c, CX, ty)}`,
      markDefs(p), "", "Interya — Décoration, Miroir, Tableau, CNC");
  },
  // mark and wordmark side by side, for headers and signs
  horizontal: (c, bg, p = "") => {
    const k = 0.56, gap = 64;
    const mw = MARK_BOX.w * k, mh = MARK_BOX.h * k;
    const wx = mw + gap, wy = (mh - H) / 2;
    const W = wx + WORD_W, pad = 30;
    return svg(`${-pad} ${-pad} ${W + 2 * pad} ${mh + 2 * pad}`,
      `${bg ? `<rect x="${-pad}" y="${-pad}" width="${W + 2 * pad}" height="${mh + 2 * pad}" fill="${bg}"/>` : ""}<g transform="scale(${k}) translate(${-MARK_BOX.x},${-MARK_BOX.y})">${markBody(c, p)}</g>${wordGroup(c, wx, wy)}`,
      markDefs(p), "", "Interya");
  },
  mark: (c, bg, p = "") => {
    const pad = 40;
    const { x, y, w, h } = MARK_BOX;
    return svg(`${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`,
      `${bg ? `<rect x="${x - pad}" y="${y - pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" fill="${bg}"/>` : ""}${markBody(c, p)}`, markDefs(p), "", "Interya");
  },
  // square, for social avatars and the favicon
  avatar: (c, bg, p = "") => {
    const side = MARK_BOX.w + 300, x = CX - side / 2, y = MARK_BOX.y + MARK_BOX.h / 2 - side / 2;
    return svg(`${x} ${y} ${side} ${side}`, `<rect x="${x}" y="${y}" width="${side}" height="${side}" fill="${bg}"/>${markBody(c, p)}`, markDefs(p), "", "Interya");
  },
  wordmark: (c, bg) => {
    const pad = 30;
    return svg(`${-pad} ${-pad} ${WORD_W + 2 * pad} ${H + 2 * pad}`, `${bg ? `<rect x="${-pad}" y="${-pad}" width="${WORD_W + 2 * pad}" height="${H + 2 * pad}" fill="${bg}"/>` : ""}${wordGroup(c, 0, 0)}`, "", "", "Interya");
  },
};

export const COLOURS = { gold: "#B5874A", ink: "#2B2420", cream: "#F4E6CF", white: "#FFFFFF" };
const variants = [
  ["gold", COLOURS.gold, null], ["ink", COLOURS.ink, null], ["white", COLOURS.white, null],
  ["gold-on-cream", COLOURS.gold, COLOURS.cream], ["cream-on-ink", COLOURS.cream, COLOURS.ink],
];
const files = [];
for (const [name, fn] of Object.entries(lockups))
  for (const [v, c, bg] of variants) {
    if (name === "avatar" && !bg) continue;
    const f = `interya-${name}-${v}.svg`;
    writeFileSync(join(out, f), fn(c, bg));
    files.push(f);
  }

/* ── the animated logo: "cut on the CNC" ── */
const toolpaths = [
  ["dome", DOME], ["frame", D_OUT], ["frame", BAR], ["ring", circle(RING.cx, RING.cy, RING.r)], ["disk", DISK],
];
const anim = (() => {
  const c = COLOURS.gold, p = "a-";
  const wy = 878, ty = 1170, pad = 70;
  const x0 = Math.min(MARK_BOX.x, CX - TAG_W / 2) - pad, x1 = Math.max(MARK_BOX.x + MARK_BOX.w, CX + TAG_W / 2) + pad;
  const y0 = MARK_BOX.y - pad, y1 = ty + 20 + pad;
  const t = { dome: 0, lattice: 0.35, frame: 0.55, ring: 1.15, disk: 1.45 };
  const style = `
  .piece { opacity: 0; transform-box: fill-box; transform-origin: center; animation: pop .55s cubic-bezier(.34,1.56,.64,1) forwards; }
  ${Object.entries(t).map(([k, s]) => `.piece-${k} { animation-delay: ${s + 0.32}s; }`).join("\n  ")}
  .tool { fill: none; stroke: ${c}; stroke-width: 4; }
  .tool .cut { stroke-dasharray: 1 1; stroke-dashoffset: 1; animation: cut .5s ease-in-out forwards, fade .3s ease forwards; }
  .bit { fill: ${COLOURS.ink}; offset-rotate: 0deg; opacity: 0; animation: run .5s ease-in-out forwards, fade .2s ease forwards; }
  .word path { stroke-dasharray: 1 1; stroke-dashoffset: 1; animation: draw .45s ease-out forwards; }
  .tagline { opacity: 0; animation: rise .6s ease-out 3.05s forwards; }
  @keyframes pop { 0% { opacity: 0; transform: scale(.86); } 100% { opacity: 1; transform: scale(1); } }
  @keyframes cut { to { stroke-dashoffset: 0; } }
  @keyframes run { from { offset-distance: 0%; opacity: 1; } to { offset-distance: 100%; opacity: 1; } }
  @keyframes fade { to { opacity: 0; } }
  @keyframes draw { to { stroke-dashoffset: 0; } }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .piece, .tagline { animation: none; opacity: 1; } .word path { animation: none; stroke-dashoffset: 0; } .tool { display: none; } }`;
  const tools = toolpaths.map(([k, d], n) => {
    const s = t[k] + (n === 2 ? 0.2 : 0);
    return `<path class="cut" pathLength="1" d="${d}" style="animation-delay:${s}s, ${s + 0.6}s"/><circle class="bit" r="11" style="offset-path:path('${d}');animation-delay:${s}s, ${s + 0.55}s"/>`;
  }).join("");
  let wi = 0;
  const word = wordGroup(c, CX - WORD_W / 2, wy).replace(/<path d=/g, () => `<path pathLength="1" style="animation-delay:${(1.95 + 0.11 * wi++).toFixed(2)}s" d=`);
  return svg(`${x0} ${y0} ${x1 - x0} ${y1 - y0}`,
    `<style>${style}</style><g class="tool">${tools}</g>${markBody(c, p)}${word}${tagGroup(c, CX, ty)}`,
    markDefs(p), "", "Interya — Décoration, Miroir, Tableau, CNC");
})();
writeFileSync(join(out, "interya-logo-animated.svg"), anim);
files.push("interya-logo-animated.svg");
console.log(files.length, "files");
