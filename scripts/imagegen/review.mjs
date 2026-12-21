/**
 * A page to judge a shoot by eye: the same shot from each folder side by side (one folder per
 * model, from `batch --out`), with its drift and whether it went to ready/ or check/, and
 * the cutouts above. Local only: a file to open in a browser, nothing is uploaded.
 *
 *   node scripts/imagegen/review.mjs C:\ai\shoots\first qwen flux
 *     -> C:\ai\shoots\first\review.html (opens it)
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** report.csv rows as objects (the batch writes every cell quoted) */
export function readReport(text) {
  const lines = text.trim().split(/\r?\n/).map((l) => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].replaceAll('""', '"')));
  const [head, ...rows] = lines;
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

async function main() {
  const [base, ...folders] = process.argv.slice(2);
  if (!base || !folders.length) throw new Error("usage: node scripts/imagegen/review.mjs <shoot folder> <out folder> [<out folder>...]");
  const thumbs = join(base, "review-thumbs");
  mkdirSync(thumbs, { recursive: true });

  // a JPEG preview for each picture: the page stays light, a click opens the full PNG
  const thumb = async (src, name, width = 640) => {
    const out = join(thumbs, name.replace(/[\\/]/g, "_").replace(/\.png$/, ".jpg"));
    if (!existsSync(out)) await sharp(src).resize({ width, withoutEnlargement: true }).flatten({ background: "#ece9e4" }).jpeg({ quality: 84 }).toFile(out);
    return `review-thumbs/${out.split(/[\\/]/).pop()}`;
  };

  const reports = Object.fromEntries(folders.map((f) => [f, existsSync(join(base, f, "report.csv")) ? readReport(readFileSync(join(base, f, "report.csv"), "utf8")) : []]));
  const files = [...new Set(Object.values(reports).flat().map((r) => r.file))];

  let cutouts = "";
  const cutDir = join(base, folders[0], "cutouts");
  if (existsSync(cutDir)) {
    for (const f of readdirSync(cutDir).filter((n) => n.endsWith(".png"))) {
      cutouts += `<figure class="cut"><a href="${esc(`${folders[0]}/cutouts/${f}`)}"><img src="${await thumb(join(cutDir, f), `cut-${f}`, 360)}" alt=""></a><figcaption>${esc(f.replace(".png", ""))}</figcaption></figure>`;
    }
  }

  let rows = "";
  for (const file of files) {
    let cells = "";
    for (const f of folders) {
      const r = reports[f].find((x) => x.file === file);
      if (!r || !r.folder || r.folder.startsWith("failed")) {
        cells += `<td class="miss">${esc(r?.folder ?? "not made")}</td>`;
        continue;
      }
      const src = join(base, f, r.folder, file);
      cells += `<td><a href="${esc(`${f}/${r.folder}/${file}`)}"><img src="${await thumb(src, `${f}-${file}`)}" alt=""></a>
        <p><b class="${r.folder}">${r.folder}</b> drift ${esc(r.drift)} · ${esc(r.seconds)} s</p></td>`;
    }
    rows += `<tr><th>${esc(file.replace(".png", "").replaceAll("-", " "))}</th>${cells}</tr>`;
  }

  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Shoot review</title>
<style>
  body { font: 15px/1.45 system-ui, sans-serif; margin: 24px; background: #f6f4f1; color: #222; }
  h1 { font-weight: 600; margin: 0 0 4px; } .lead { color: #555; margin: 0 0 20px; max-width: 70ch; }
  .cuts { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 28px; }
  .cut img { height: 180px; background: repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 16px 16px; border-radius: 4px; }
  figure { margin: 0; } figcaption { font-size: 13px; color: #555; }
  table { border-collapse: collapse; } th, td { padding: 8px; vertical-align: top; text-align: left; }
  thead th { position: sticky; top: 0; background: #f6f4f1; font-size: 17px; }
  tbody th { width: 160px; font-weight: 500; text-transform: capitalize; }
  td img { width: min(40vw, 460px); border-radius: 4px; display: block; }
  td p { margin: 4px 0 0; font-size: 13px; color: #555; } .miss { color: #a33; }
  b.ready { color: #1d6b38; } b.check { color: #a35a00; }
</style>
<h1>Shoot review</h1>
<p class="lead">The same shot from each model, side by side. The product's own pixels are kept exact in every picture: compare the light, the shadows, the room and, for mirrors, the reflection. <b class="check">check</b> means the model had moved the product (drift above 0.12) before it was put back. Click a picture for the full size.</p>
${cutouts ? `<h2>Cutouts</h2><div class="cuts">${cutouts}</div>` : ""}
<table><thead><tr><th></th>${folders.map((f) => `<th>${esc(f)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></html>`;
  const page = join(base, "review.html");
  writeFileSync(page, html);
  console.log(`wrote ${page}`);
  if (process.platform === "win32") execFile("cmd", ["/c", "start", "", page]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  });
}
