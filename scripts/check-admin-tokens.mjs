// Fails when an admin stylesheet or component uses a raw colour instead of a token
// (docs/ADMIN-DESIGN.md §2). Colours live only in app/admin/tokens.css. A line that must keep a
// literal (browser metadata, for example) says why with a "token-check: allow" comment.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// fileURLToPath, not URL.pathname: on Windows pathname is "/C:/..." and no folder is found (CON-226).
const root = fileURLToPath(new URL("..", import.meta.url));
const dirs = ["app/admin", "components/admin"].map((d) => join(root, d));
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
// The token homes (ADR 0004): tokens.css for the shared --a- tokens, astryx.css for the Astryx theme
// layer and chart colours. components/admin/charts is Bklit's vendored code with its upstream
// default colours; Interya screens give it --chart-* tokens from astryx.css.
const skip = new Set([join(root, "app/admin/tokens.css"), join(root, "app/admin/astryx.css")]);
const skipDirs = [join(root, "components/admin/charts")];

const files = [];
const walk = (d) => {
  let names;
  try { names = readdirSync(d); } catch { return; }
  for (const n of names) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) { if (!skipDirs.includes(p)) walk(p); }
    else if (/\.(css|tsx|ts)$/.test(n) && !/\.test\.tsx?$/.test(n) && !skip.has(p)) files.push(p);
  }
};
dirs.forEach(walk);
// No file at all means the walk is broken, not that the admin is clean: fail instead of passing.
if (!files.length) {
  console.error(`admin tokens: no file found under ${dirs.join(", ")}; the check read nothing`);
  process.exit(1);
}

const hits = [];
for (const f of files) {
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    if (line.includes("token-check: allow")) return;
    // ignore comments and URLs with fragments
    const code = line.replace(/\/\*.*?\*\/|\/\/.*$/g, "").replace(/https?:\/\/\S+/g, "");
    if (COLOUR.test(code)) hits.push(`${relative(root, f)}:${i + 1}: ${line.trim().slice(0, 120)}`);
  });
}
if (hits.length) {
  console.error(`Raw colours outside app/admin/tokens.css (use a --a- token):\n${hits.join("\n")}`);
  process.exit(1);
}
console.log(`admin tokens: ${files.length} files clean`);
