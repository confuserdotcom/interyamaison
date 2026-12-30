// Draws the pieces of 2026-12-30 (CON-167) to scale, in centimetres, in one of the site's own bare rooms. These drawings
// are not shown: they give codex-pieces.mjs the exact shape and proportions of each piece.
//   node scripts/catalogue/render-pieces.mjs <folder> [slug ...]
//   BASE=http://localhost:3112 node scripts/catalogue/render-pieces.mjs <folder> mur-tv-complet   (needs the site running)
// Needs Google Chrome. Writes <folder>/<slug>.jpg, 1120 x 1400.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { open, sleep } from "../e2e/browser.mjs";

const data = (p, type = "webp") => `data:image/${type};base64,${readFileSync(join("public", p)).toString("base64")}`;
const [out, ...only] = process.argv.slice(2);
if (!out) throw new Error("usage: render-pieces.mjs <folder> [slug ...]");
mkdirSync(out, { recursive: true });

/** the rooms: a picture, the 4:5 part of it that is used, how many of its pixels make a centimetre, and where its floor meets the wall */
const ROOMS = {
  sofa: { src: data("ambiance/salon-avant.webp"), w: 1024, h: 1024, x: 102, y: 0, vh: 1024, cm: 3.45, mid: 512, floor: 806 },
  wall: { src: data("materials/wall-room.webp"), w: 1600, h: 603, x: 545, y: 0, vh: 603, cm: 2.05, mid: 786, floor: 545 },
};
const GOLD = `<linearGradient id="strip" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0c184"/><stop offset=".35" stop-color="#a27c43"/><stop offset=".6" stop-color="#d9b877"/><stop offset="1" stop-color="#8d6a36"/></linearGradient>`;
const reflection = data("materials/reflection.webp"), wood = (id) => data(`finitions/${id}.webp`);

/** one or several mirrors that share one reflection, as they would on a wall. `box`: what they cover together */
const mirrors = (paths, box, k, { lit = false, strip = true } = {}) => `
  ${lit ? paths.map((d) => `<path d="${d}" fill="#ffd598" stroke="#ffcf8a" stroke-width="${k * 7}" filter="url(#halo)" opacity=".95"/>`).join("") : ""}
  ${paths.map((d) => `<path d="${d}" fill="#3a2a1c" opacity=".42" filter="url(#drop)" transform="translate(${k * 1.4} ${k * 2.4})"/>`).join("")}
  <clipPath id="glass">${paths.map((d) => `<path d="${d}"/>`).join("")}</clipPath>
  <g clip-path="url(#glass)">
    <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#cfc8bd"/>
    <image href="${reflection}" x="${box.x - box.w * 0.08}" y="${box.y - box.h * 0.05}" width="${box.w * 1.16}" height="${box.h * 1.15}" preserveAspectRatio="xMidYMid slice"/>
    <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="url(#shine)"/>
  </g>
  ${paths.map((d) => `<path d="${d}" fill="none" stroke="${strip ? "url(#strip)" : "#e9f1ef"}" stroke-width="${strip ? k : k * 0.35}"/>`).join("")}`;
/** a board with its grain, a dark joint round it */
const board = (id, x, y, w, h, extra = "") => `<g>${extra}<clipPath id="c${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#c${id})"><image href="${wood(id.replace(/\d+$/, ""))}" x="${x}" y="${y}" width="${Math.max(w, h)}" height="${Math.max(w, h)}" preserveAspectRatio="xMidYMid slice"/></g></g>`;
const shade = (x, y, w, h, k, o = 0.5) => `<rect x="${x + k}" y="${y + k * 3}" width="${w}" height="${h}" fill="#2a1a0e" opacity="${o}" filter="url(#drop)"/>`;
const vase = (x, foot, k) => `<g transform="translate(${x} ${foot - 78 * k * 0.42}) scale(${k * 0.42})"><g fill="none" stroke="#6e6047" stroke-width="1" stroke-linecap="round"><path d="M21 50C20 34 14 22 8 11M21 50C22 32 24 18 23 3M22 50C25 36 32 25 38 17M20 40C17 34 12 31 7 29M23 34C27 29 30 24 31 17"/></g><g fill="#a08a62"><circle cx="8" cy="11" r="2"/><circle cx="23" cy="3" r="2"/><circle cx="38" cy="17" r="2"/><circle cx="7" cy="29" r="1.8"/><circle cx="31" cy="17" r="1.8"/></g><path d="M17 47H27C27 52 34 55 34 64C34 72 29 78 22 78C15 78 10 72 10 64C10 55 17 52 17 47Z" fill="url(#clay)"/></g>`;
/** an open niche seen from the front: its frame, its back in shade, its shelves, its strip of light and what stands in it */
const niche = (x, y, w, h, k, { lit = false, glass = false, shelves = 2 } = {}) => {
  const t = 1.8 * k, rows = Array.from({ length: shelves }, (_, i) => y + ((i + 1) * h) / (shelves + 1));
  const feet = [...rows, y + h - t];
  return `${shade(x, y, w, h, k)}${board("oak1", x, y, w, h)}
    <rect x="${x + t}" y="${y + t}" width="${w - 2 * t}" height="${h - 2 * t}" fill="#4d3722"/>
    <rect x="${x + t}" y="${y + t}" width="${w - 2 * t}" height="${h - 2 * t}" fill="url(#deep)"/>
    ${lit ? feet.map((f, i) => { const top = i ? rows[i - 1] + t : y + t; return `<rect x="${x + t}" y="${top}" width="${w - 2 * t}" height="${f - top}" fill="url(#lamp)"/><rect x="${x + t * 1.6}" y="${top}" width="${w - 3.2 * t}" height="${k * 0.7}" fill="#fff6e0"/>`; }).join("") : ""}
    ${rows.map((r) => `<rect x="${x + t}" y="${r}" width="${w - 2 * t}" height="${t}" fill="#cda877"/><rect x="${x + t}" y="${r + t}" width="${w - 2 * t}" height="${k}" fill="#1c1108" opacity=".5"/>`).join("")}
    ${vase(x + w / 2 - 9.5 * k, feet.at(-1), k * 0.86)}
    ${feet.length > 1 ? `<g transform="translate(${x + w * 0.2} ${feet[0] - 9 * k})"><rect width="${3 * k}" height="${9 * k}" fill="#74563c"/><rect x="${3.2 * k}" y="${1.4 * k}" width="${2.4 * k}" height="${7.6 * k}" fill="#e8e2d6"/><rect x="${5.8 * k}" y="${0.6 * k}" width="${3.2 * k}" height="${8.4 * k}" fill="#a95d40"/></g>` : ""}
    ${feet.length > 2 ? `<ellipse cx="${x + w * 0.5}" cy="${feet[1] - 3 * k}" rx="${7 * k}" ry="${3.2 * k}" fill="#efe7da"/><ellipse cx="${x + w * 0.5}" cy="${feet[1] - 5 * k}" rx="${6.4 * k}" ry="${1.3 * k}" fill="#8d7a60"/>` : ""}
    ${glass ? `<rect x="${x + t * 0.5}" y="${y + t * 0.5}" width="${w - t}" height="${h - t}" fill="url(#pane)" stroke="#e7f2f0" stroke-width="${k * 0.5}"/>` : ""}`;
};

const PIECES = {
  "miroir-duo": ["sofa", (r) => { const k = r.cm, y = 112, h = 112 * k, w = 42 * k, g = 7 * k; const at = [r.mid - g / 2 - w, r.mid + g / 2]; return mirrors(at.map((x) => round(x, y, w, h, w / 2)), { x: at[0], y, w: 2 * w + g, h }, k); }],
  "miroir-trio": ["sofa", (r) => { const k = r.cm, y = 112, h = 112 * k, w = 30 * k, g = 9 * k, x0 = r.mid - 1.5 * w - g; return mirrors([0, 1, 2].map((i) => round(x0 + i * (w + g), y, w, h, 1.5 * k)), { x: x0, y, w: 3 * w + 2 * g, h }, k); }],
  "miroir-vagues-jumelles": ["sofa", (r) => {
    const k = r.cm, y = 108, h = 116 * k, w = 44 * k, x = r.mid - w, e = r.mid + w, sway = 13 * k, gap = 1.1 * k, c = 20 * k;
    // the same curve cuts both: down one side of the left mirror, up the other side of the right one
    const wave = (dx, down) => { const p = [[0, 0], [1, 0.25], [0, 0.5], [-1, 0.75], [0, 1]].map(([s, v]) => [r.mid + dx + s * sway, y + v * h]); const q = down ? p : [...p].reverse(); return q.slice(1).map(([px, py], i) => { const [ox, oy] = q[i], m = (oy + py) / 2, first = (i % 2 === 0); return first ? `C${ox + (px - ox) * 0.55} ${oy + (py - oy) * 0.45} ${px} ${m + (py - oy) * 0.12} ${px} ${py}` : `C${ox} ${m - (py - oy) * 0.12} ${px - (px - ox) * 0.55} ${py - (py - oy) * 0.45} ${px} ${py}`; }).join(""); };
    return mirrors([`M${r.mid - gap} ${y}${wave(-gap, true)}L${x + c} ${y + h}Q${x} ${y + h} ${x} ${y + h - c}V${y + c}Q${x} ${y} ${x + c} ${y}Z`, `M${r.mid + gap} ${y + h}${wave(gap, false)}L${e - c} ${y}Q${e} ${y} ${e} ${y + c}V${y + h - c}Q${e} ${y + h} ${e - c} ${y + h}Z`], { x, y, w: 2 * w, h }, k);
  }],
  "miroir-sur-support": ["wall", (r) => { const k = r.cm, w = 80 * k, h = 178 * k, x = r.mid - w / 2, foot = r.floor + 9 * k, y = foot - h - 4 * k;
    return `<ellipse cx="${r.mid}" cy="${foot + k}" rx="${w * 0.72}" ry="${k * 5}" fill="#2a1a0e" opacity=".45" filter="url(#drop)"/>
      <path d="M${x + w * 0.2} ${foot - 26 * k}L${x - 6 * k} ${foot - 5 * k}M${x + w * 0.8} ${foot - 26 * k}L${x + w + 6 * k} ${foot - 5 * k}" stroke="#6d5128" stroke-width="${k * 1.6}" stroke-linecap="round"/>
      ${mirrors([`M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`], { x, y, w, h }, k)}
      <path d="M${x - 5 * k} ${foot}H${x + 12 * k}M${x + w - 12 * k} ${foot}H${x + w + 5 * k}" stroke="url(#strip)" stroke-width="${k * 2.2}" stroke-linecap="round"/><path d="M${x + 3 * k} ${foot}V${foot - 6 * k}M${x + w - 3 * k} ${foot}V${foot - 6 * k}" stroke="#a27c43" stroke-width="${k * 2}"/>`; }],
  "entree-demi-lune-bois": ["wall", (r) => { const k = r.cm, h = 235 * k, w = 95 * k, x = r.mid + 6 * k - w, y = r.floor - h, d = 62 * k, cy = r.floor - 145 * k, e = x + w, pitch = 4.6 * k;
    return `<g>${mirrors([`M${e} ${cy - d}A${d} ${d} 0 0 1 ${e} ${cy + d}Z`], { x: e, y: cy - d, w: d, h: 2 * d }, k, { lit: true, strip: false })}</g>
      ${shade(x, y, w, h, k, 0.55)}${board("walnut1", x, y, w, h)}
      ${Array.from({ length: Math.round(w / pitch) }, (_, i) => `<rect x="${x + i * pitch}" y="${y}" width="${1.2 * k}" height="${h}" fill="#120a05" opacity=".82"/><rect x="${x + i * pitch + 1.2 * k}" y="${y}" width="${0.5 * k}" height="${h}" fill="#fff" opacity=".16"/>`).join("")}`; }],
  "tiroir-suspendu": ["wall", (r) => { const k = r.cm * 1.75, w = 100 * k, h = 22 * k, x = r.mid - w / 2, y = 300;
    return `${shade(x, y, w, h, k, 0.6)}<path d="M${x} ${y}L${x + 5 * k} ${y - 4 * k}H${x + w - 5 * k}L${x + w} ${y}Z" fill="#d9b98d"/>${board("oak1", x, y, w, h)}<rect x="${x}" y="${y}" width="${w}" height="${1.1 * k}" fill="#140b06" opacity=".75"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#front)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#2c1a0d" stroke-opacity=".4" stroke-width="${0.4 * k}"/>
      ${vase(x + 9 * k, y - 1.5 * k, k * 0.9)}<g transform="translate(${x + 68 * k} ${y - 7.5 * k})"><rect width="${22 * k}" height="${2.4 * k}" y="${3.8 * k}" fill="#e8e2d6"/><rect x="${1.5 * k}" y="${1.6 * k}" width="${19 * k}" height="${2.2 * k}" fill="#74563c"/></g>`; }],
  "niche-murale": ["wall", (r) => { const k = r.cm * 1.75; return niche(r.mid - 15 * k, 110, 30 * k, 100 * k, k, { lit: true }); }],
  "vitre-niche": ["wall", (r) => { const k = r.cm * 1.75; return niche(r.mid - 15 * k, 110, 30 * k, 100 * k, k, { lit: true, glass: true }); }],
};
function round(x, y, w, h, r) { return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`; }

const page = (room, draw) => { const r = ROOMS[room], vw = (r.vh * 4) / 5;
  return `<!doctype html><style>body{margin:0}</style><svg xmlns="http://www.w3.org/2000/svg" width="1120" height="1400" viewBox="${r.x} ${r.y} ${vw} ${r.vh}" preserveAspectRatio="xMidYMid slice"><defs>${GOLD}
  <linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset=".56" stop-color="#fff" stop-opacity=".18"/><stop offset=".66" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>
  <linearGradient id="lamp" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffdc9c" stop-opacity=".95"/><stop offset=".5" stop-color="#ffc477" stop-opacity=".5"/><stop offset="1" stop-color="#ffb866" stop-opacity=".22"/></linearGradient>
  <linearGradient id="front" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
  <linearGradient id="pane" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".42"/><stop offset=".22" stop-color="#fff" stop-opacity=".3"/><stop offset=".23" stop-color="#fff" stop-opacity=".05"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset=".51" stop-color="#fff" stop-opacity=".24"/><stop offset=".6" stop-color="#fff" stop-opacity=".2"/><stop offset=".61" stop-color="#fff" stop-opacity=".04"/></linearGradient>
  <radialGradient id="clay" cx="30%" cy="32%" r="72%"><stop stop-color="#fff9ed"/><stop offset=".58" stop-color="#d4c7b3"/><stop offset="1" stop-color="#88715a"/></radialGradient>
  <filter id="drop" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${r.cm * 2.2}"/></filter><filter id="halo" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${r.cm * 6}"/></filter></defs>
  <image href="${r.src}" width="${r.w}" height="${r.h}"/>${draw(r)}</svg>`; };

const dir = mkdtempSync(join(tmpdir(), "pieces-"));
const b = await open(1120, 1400);
await b.send("Emulation.setDeviceMetricsOverride", { width: 1120, height: 1400, deviceScaleFactor: 1, mobile: false });
for (const [slug, [room, draw]] of Object.entries(PIECES)) {
  if (only.length && !only.includes(slug)) continue;
  const file = join(dir, `${slug}.html`), png = join(dir, `${slug}.png`);
  writeFileSync(file, page(room, draw));
  await b.go(`file://${file}`, { wait: 500 }); await sleep(250);
  await b.shot(png);
  await sharp(png).resize(1120, 1400, { fit: "cover" }).jpeg({ quality: 84, mozjpeg: true }).toFile(join(out, `${slug}.jpg`));
  console.log(slug);
}
// the complete TV wall is what the wall composer draws, lit: taken from a running site when one is given (BASE=http://localhost:3112)
if (process.env.BASE && (!only.length || only.includes("mur-tv-complet"))) {
  const png = join(dir, "tv.png"), press = async (sel) => { await b.ev(`document.querySelector(${JSON.stringify(sel)}).click(); true`); await sleep(500); };
  await b.go(`${process.env.BASE}/fr/catalogue/bois`, { wait: 4000 });
  await press('input[name="cp-work"][value="tv"]');
  await press("#cp-tab-material"); await press('input[name="cp-wood"][value="oak"]');
  await press("#cp-tab-storage"); await press('[data-add="niche"]'); await press('input[name="piece-led"]');
  await press("#cp-tab-light");
  await b.ev(`(() => { const s = document.createElement("style"); s.textContent = ".cp-stage{position:fixed!important;inset:0!important;height:1400px!important;z-index:2147483647!important}.cp-stage>:not(.cp-picture){display:none!important}.ws{--available:74cqw!important;--floor:16cqh!important}"; document.head.append(s); document.body.append(document.querySelector(".cp-stage")); return true; })()`);
  await sleep(1500); await b.shot(png);
  await sharp(png).resize(1120, 1400, { fit: "cover" }).jpeg({ quality: 84, mozjpeg: true }).toFile(join(out, "mur-tv-complet.jpg"));
  console.log("mur-tv-complet");
}
b.close();
rmSync(dir, { recursive: true, force: true });
process.exit(0);
