/**
 * A page to describe a wall seen at an angle, by clicking: its four corners, then where the
 * piece goes. It gives the room's entry for a shoot list (batch.mjs), ready to paste.
 *
 *   npm run imagegen -- wall --room C:\ai\shoots\december\rooms\bain-45.png
 *
 * Writes <photo>-wall.html beside the photo and opens it. A local file: nothing is sent.
 * Uses the same maths as the batch (perspective.mjs), copied into the page.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { homography, isConvex, onWall, project, solve, wallSize } from "./perspective.mjs";

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/** the page, for one room photo (its bytes inlined, so the file works anywhere) */
export function wallPage(photoPath) {
  const ext = extname(photoPath).toLowerCase();
  const mime = MIME[ext];
  if (!mime) throw new Error(`a room photo is .png, .jpg or .webp, not ${ext || "no extension"}`);
  const src = `data:${mime};base64,${readFileSync(photoPath).toString("base64")}`;
  const name = basename(photoPath);
  const maths = [solve, homography, project, isConvex, wallSize, onWall].map((f) => f.toString()).join("\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Wall: ${esc(name)}</title>
<style>
body{font:15px/1.45 system-ui,sans-serif;margin:0;display:flex;gap:20px;padding:16px;background:#f4f1ec;color:#222}
#pic{position:relative;flex:none;background:repeating-linear-gradient(45deg,#ddd8cf 0 10px,#e6e1d8 10px 20px);cursor:crosshair}#pic img{display:block;max-height:58vh;max-width:40vw}
svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
aside{max-width:440px}h1{font-size:19px;margin:0 0 8px}ol{padding-left:20px}li.on{font-weight:700}li.done{color:#888}
label{display:block;margin:10px 0 2px}input{font:inherit;width:90px;padding:4px}
pre{background:#fff;border:1px solid #ccc;padding:10px;white-space:pre-wrap;font-size:13px}
button{font:inherit;padding:8px 14px;margin:6px 6px 0 0;cursor:pointer}.err{color:#a00}
</style>
<div id="pic"><img id="img" src="${src}" alt="the room photo"><svg id="ov"></svg></div>
<aside>
<h1>The wall in ${esc(name)}</h1>
<ol id="steps">
<li>Click the wall's <b>top-left</b> corner, where it meets the ceiling. Outside the photo? Click where it would be, in the striped margin</li>
<li>Its <b>top-right</b>, on the same ceiling line</li>
<li>Its <b>bottom-right</b>, on the dashed line below it (where the wall meets the floor)</li>
<li>Its <b>bottom-left</b>, on the dashed line below the first</li>
<li>Where the <b>centre of the piece</b> goes</li>
</ol>
<p>The four sides must follow the wall: top along the ceiling, bottom along the floor. The bottom corners snap straight below the top ones: a wall's sides are vertical in the photo. A guess behind furniture is fine. The blue outline is the piece at its real size: if it looks too big or too small, the height below is wrong.</p>
<label for="h">Height of the left side, in cm (floor to ceiling: about 260)</label><input id="h" type="number" value="260" min="10">
<label for="piece">The piece's size in cm, width x height (or one number for a round one)</label><input id="piece" type="text" value="60x90">
<label for="fov">Camera's field of view, degrees (a phone, a render: 60 to 70)</label><input id="fov" type="number" value="65" min="20" max="120">
<p id="msg"></p>
<pre id="out">Click the corners on the photo.</pre>
<button id="copy">Copy</button><button id="undo">Undo a click</button><button id="reset">Start again</button>
</aside>
<script>
${maths}
const NAME = ${JSON.stringify(name)};
const img = document.getElementById("img"), ov = document.getElementById("ov"), out = document.getElementById("out"), msg = document.getElementById("msg");
let pts = [];
const nat = () => [img.naturalWidth, img.naturalHeight];
// a margin around the photo, a quarter of it on each side, to click corners it does not show
const M = 0.25;
function frame() {
  const pic = document.getElementById("pic");
  pic.style.padding = img.clientHeight * M + "px " + img.clientWidth * M + "px";
}
img.complete ? frame() : img.addEventListener("load", frame);
addEventListener("resize", () => { frame(); draw(); });
document.getElementById("pic").addEventListener("click", (e) => {
  if (pts.length >= 5) return;
  const r = img.getBoundingClientRect(), [W, H] = nat();
  const p = [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height];
  // bottom-right below top-right, bottom-left below top-left: the wall's sides are vertical
  if (pts.length === 2) p[0] = pts[1][0];
  if (pts.length === 3) p[0] = pts[0][0];
  pts.push(p);
  draw();
});
document.getElementById("undo").onclick = () => { pts.pop(); draw(); };
document.getElementById("reset").onclick = () => { pts = []; draw(); };
document.getElementById("copy").onclick = () => navigator.clipboard.writeText(out.textContent);
for (const id of ["h", "fov", "piece"]) document.getElementById(id).oninput = draw;
function draw() {
  const [W, H] = nat();
  ov.setAttribute("viewBox", -M * W + " " + -M * H + " " + (1 + 2 * M) * W + " " + (1 + 2 * M) * H);
  ov.setAttribute("preserveAspectRatio", "none");
  let s = "";
  const c = pts.slice(0, 4);
  if (c.length > 1) s += '<polyline points="' + c.map((p) => p.join(",")).join(" ") + (c.length === 4 ? " " + c[0].join(",") : "") + '" fill="rgba(255,200,0,.15)" stroke="#f90" stroke-width="' + W / 300 + '"/>';
  // where the bottom corners will snap
  for (const i of [0, 1]) if (pts[i] && pts.length < 4) s += '<line x1="' + pts[i][0] + '" y1="' + -M * H + '" x2="' + pts[i][0] + '" y2="' + (1 + M) * H + '" stroke="#f90" stroke-dasharray="' + W / 80 + '" stroke-width="' + W / 450 + '"/>';
  pts.forEach((p, i) => { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + W / 120 + '" fill="' + (i === 4 ? "#06f" : "#f90") + '" stroke="#fff" stroke-width="' + W / 400 + '"/>'; });
  ov.innerHTML = s;
  document.querySelectorAll("#steps li").forEach((li, i) => { li.className = i < pts.length ? "done" : i === pts.length ? "on" : ""; });
  msg.textContent = ""; msg.className = "";
  if (pts.length < 4) { out.textContent = "Click the corners on the photo."; return; }
  if (!isConvex(c)) { msg.textContent = "Those corners cross: undo and click them in order, top-left, top-right, bottom-right, bottom-left."; msg.className = "err"; out.textContent = ""; return; }
  const cm = wallSize(c, Number(document.getElementById("h").value) || 260, W, H, Number(document.getElementById("fov").value) || 65);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const room = { photo: NAME, wall: { corners: c.map(([x, y]) => [r3(x / W), r3(y / H)]), cm }, hang: pts[4] ? onWall(c, pts[4]) : [0.5, 0.5] };
  if (!pts[4]) msg.textContent = "Now click where the centre of the piece goes (hang is 0.5, 0.5 until then).";
  out.textContent = JSON.stringify(room);
  // the piece at its real size, as the batch will place it
  const m = String(document.getElementById("piece").value).trim().toLowerCase().match(/^(\\d+(?:[.,]\\d+)?)(?:\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?))?$/);
  if (m && pts[4]) {
    const pw = Number(m[1].replace(",", ".")), ph = m[2] ? Number(m[2].replace(",", ".")) : pw;
    const toPhoto = homography([[0, 0], [cm[0], 0], [cm[0], cm[1]], [0, cm[1]]], c);
    const cx = room.hang[0] * cm[0], cy = room.hang[1] * cm[1];
    const q = [[cx - pw / 2, cy - ph / 2], [cx + pw / 2, cy - ph / 2], [cx + pw / 2, cy + ph / 2], [cx - pw / 2, cy + ph / 2]].map((pt) => project(toPhoto, pt));
    ov.innerHTML += '<polygon points="' + q.map((pt) => pt.join(",")).join(" ") + '" fill="rgba(0,100,255,.25)" stroke="#06f" stroke-width="' + W / 300 + '"/>';
  }
}
</script></html>`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
}

/** writes the page beside the photo; returns its path */
export function writeWallPage(photoPath) {
  const file = photoPath.replace(/\.[^.\\/]+$/, "") + "-wall.html";
  writeFileSync(file, wallPage(photoPath));
  return file;
}

