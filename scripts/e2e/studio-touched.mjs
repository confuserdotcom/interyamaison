// Says whether a pull request changes what the 3D studio draws, so CI runs the draw-call budget
// (scripts/e2e/budget.mjs) only then (CON-190). "What the studio draws" is every file the studio
// imports, found by walking its imports from components/studio/ and the configurator page, plus
// the room sets, the tools that make them, the budget gate itself and the dependencies (three
// and its kin live in package-lock.json). Walking the imports, not a hand-kept list, means a new
// lib/ file the studio starts to use is covered without anyone remembering to add it.
//
//   gh pr diff <n> --name-only | node scripts/e2e/studio-touched.mjs
// prints the first studio file changed and exits 0, or prints why not and exits 1.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
// Repo-relative paths are compared with what git prints, which always uses "/". The posix helpers
// keep them that way on Windows too, where node:path would give "\" and nothing would match (CON-226).
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

/** Changes to these always count, imported or not. The gate itself (this script, the CI workflow) is
 * on the list so a change to it proves itself on its own pull request. */
const ALWAYS = [/^public\/rooms\//, /^scripts\/rooms\//, /^scripts\/e2e\/(budget|browser|studio-touched)\.mjs$/, /^\.github\/workflows\/ci\.yml$/, /^lib\/(quality|roomFiles\.json)/, /^package(-lock)?\.json$/, /^next\.config\./];

/** Where the walk starts: the studio's components and the page that mounts them. */
export const ENTRIES = ["components/studio", "app/[lang]/configurateur"];

const EXT = ["", ".ts", ".tsx", ".js", ".mjs", ".json", "/index.ts", "/index.tsx", "/index.js"];

/**
 * The local modules a source file imports: static, side-effect, re-export, type and dynamic
 * imports whose specifier starts with "@/" or ".". Packages are left out.
 * @param {string} src
 * @returns {string[]}
 */
export function importsOf(src) {
  const out = new Set();
  for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
    if (m[1].startsWith("@/") || m[1].startsWith(".")) out.add(m[1]);
  }
  return [...out];
}

/**
 * Every repo file reachable from `entries` through local imports, paths relative to the repo root.
 * @param {string[]} entries files to start from
 * @param {(file: string) => string | undefined} read a file's text
 * @param {(file: string) => boolean} exists whether a file is there
 * @returns {Set<string>}
 */
export function studioFiles(entries, read, exists) {
  const seen = new Set();
  const todo = [...entries];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (file.endsWith(".json") || file.endsWith(".css")) continue;
    for (const spec of importsOf(read(file) ?? "")) {
      const base = spec.startsWith("@/") ? spec.slice(2) : posix.normalize(posix.join(posix.dirname(file), spec));
      const hit = EXT.map((e) => base + e).find(exists);
      if (hit) todo.push(hit);
    }
  }
  return seen;
}

/**
 * The first changed file that touches the studio, or null.
 * @param {string[]} changed paths relative to the repo root
 * @param {Set<string>} files what studioFiles found
 * @returns {string | null}
 */
export function touchesStudio(changed, files) {
  return changed.find((f) => files.has(f) || ALWAYS.some((re) => re.test(f))) ?? null;
}

/** Every file under a folder, relative to the root. */
function walk(root, dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((n) => {
    const rel = posix.join(dir, n);
    return statSync(join(root, rel)).isDirectory() ? walk(root, rel) : [rel];
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  const isFile = (f) => existsSync(join(root, f)) && statSync(join(root, f)).isFile();
  const entries = ENTRIES.flatMap((d) => walk(root, d)).filter((f) => /\.(tsx?|m?js)$/.test(f));
  const files = studioFiles(entries, (f) => (isFile(f) ? readFileSync(join(root, f), "utf8") : undefined), isFile);
  const changed = readFileSync(0, "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  const hit = touchesStudio(changed, files);
  if (hit) {
    console.log(`touches the studio: ${hit} (${files.size} studio files, ${changed.length} changed)`);
  } else {
    console.log(`does not touch the studio: none of ${changed.length} changed files is among its ${files.size} files`);
    process.exitCode = 1;
  }
}
