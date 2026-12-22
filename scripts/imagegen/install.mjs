/**
 * Installs the local image studio: ComfyUI portable (its own Python, CUDA and PyTorch, so
 * nothing touches the system Python) and one or more model sets from models.json.
 *
 *   node scripts/imagegen/install.mjs                       ComfyUI + the default sets (flux3-klein, cutout); FLUX is gated: HF_TOKEN
 *   node scripts/imagegen/install.mjs --set qwen-edit-2511  the other model (Apache-2.0, no token): ADR 0034
 *   node scripts/imagegen/install.mjs --from C:\ai\dl       adopt files already downloaded there
 *   node scripts/imagegen/install.mjs --home D:\ai          install somewhere else (default C:\ai)
 *
 * Safe to run again: downloads resume, every model is checked against the SHA-256 that
 * Hugging Face publishes, and a file that is already right is left alone. The home folder
 * must be a plain ASCII path: ComfyUI's Python breaks on accents (C:\Users\DELLÎ9 is one).
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(here, "models.json"), "utf8"));

function args(argv) {
  const o = { home: "C:\\ai", sets: [], from: "" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--home") o.home = argv[++i];
    else if (argv[i] === "--set") o.sets.push(argv[++i]);
    else if (argv[i] === "--from") o.from = argv[++i];
    else throw new Error(`unknown option ${argv[i]}`);
  }
  if (!o.sets.length) o.sets.push("flux3-klein", "cutout", "upscale");
  return o;
}

const o = args(process.argv.slice(2));
if (!/^[\x20-\x7e]+$/.test(o.home)) throw new Error(`--home must be a plain ASCII path, got ${o.home}`);
const portable = join(o.home, "ComfyUI_windows_portable");
const models = join(portable, "ComfyUI", "models");
// HF_TOKEN, or the token saved in <home>\hf_token.txt (so it never sits in a chat or a shell history)
const tokenFile = join(o.home, "hf_token.txt");
const token = process.env.HF_TOKEN?.trim() || (existsSync(tokenFile) ? readFileSync(tokenFile, "utf8").trim() : "");

await installComfy();
for (const name of o.sets) await installSet(name);
writeStart();
console.log(`\nDone. Start ComfyUI with:  ${join(o.home, "start-comfy.bat")}\nthen, once, save its Interya workflow:  npm run imagegen:ui`);

async function installComfy() {
  if (existsSync(join(portable, "ComfyUI", "main.py"))) return console.log(`ComfyUI already in ${portable}`);
  const archive = join(o.home, "dl", "comfy.7z");
  mkdirSync(dirname(archive), { recursive: true });
  // a finished archive from an earlier run is reused: GitHub's file server can be very slow
  const head = await fetch(manifest.comfyui.url, { method: "HEAD", redirect: "follow" });
  const size = Number(head.headers.get("content-length") ?? 0);
  if (!(size && existsSync(archive) && statSync(archive).size === size)) await download(manifest.comfyui.url, archive);
  console.log("extracting ComfyUI (2 GB, about a minute)…");
  // Windows' own tar.exe is libarchive and reads .7z; Git's GNU tar does not
  execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-xf", archive, "-C", o.home], { stdio: "inherit" });
  if (!existsSync(join(portable, "ComfyUI", "main.py"))) throw new Error(`extraction did not produce ${portable}`);
}

async function installSet(name) {
  const set = manifest.sets[name];
  if (!set) throw new Error(`unknown set ${name} (known: ${Object.keys(manifest.sets).join(", ")})`);
  if (set.gated && !token) throw new Error(`${name} is gated. ${set.license}`);
  console.log(`\n${name}: ${set.license}`);
  for (const f of set.files) {
    const target = join(models, f.dir, f.as ?? basename(f.path));
    const info = await hfInfo(f.repo, f.path);
    const sha = info.lfs?.oid;
    const adopt = o.from && join(o.from, f.as ?? basename(f.path));
    if (await matches(target, info.size, sha)) {
      console.log(`  ok  ${f.as ?? basename(f.path)}`);
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    if (adopt && existsSync(adopt) && !existsSync(target)) renameSync(adopt, target);
    else await download(`https://huggingface.co/${f.repo}/resolve/main/${f.path}`, target, token);
    if (!(await matches(target, info.size, sha))) throw new Error(`${target} does not match Hugging Face's size or SHA-256: delete it and run again`);
    console.log(`  ok  ${f.as ?? basename(f.path)} (checked)`);
  }
}

async function hfInfo(repo, path) {
  const res = await fetch(`https://huggingface.co/api/models/${repo}/paths-info/main`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ paths: [path] }),
  });
  if (!res.ok) throw new Error(`Hugging Face ${res.status} for ${repo}/${path}${res.status === 401 || res.status === 403 ? ": accept the license on the model page and set HF_TOKEN" : ""}`);
  const [info] = await res.json();
  if (!info) throw new Error(`${repo} has no file ${path}`);
  return info;
}

async function matches(file, size, sha) {
  if (!existsSync(file) || statSync(file).size !== size) return false;
  if (!sha) return true; // small files outside LFS (workflows): the size is the check
  const h = createHash("sha256");
  await pipeline(createReadStream(file), h);
  return h.digest("hex") === sha;
}

/** download with resume: an interrupted 20 GB file continues where it stopped */
async function download(url, file, auth) {
  const part = `${file}.part`;
  const have = existsSync(part) ? statSync(part).size : 0;
  const res = await fetch(url, { headers: { ...(have ? { Range: `bytes=${have}-` } : {}), ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, redirect: "follow" });
  if (!res.ok && res.status !== 206) throw new Error(`download ${res.status} for ${url}`);
  const total = have + Number(res.headers.get("content-length") ?? 0);
  let done = have;
  let last = 0;
  const body = Readable.fromWeb(res.body);
  body.on("data", (c) => {
    done += c.length;
    if (Date.now() - last > 5000) {
      last = Date.now();
      process.stdout.write(`  ${basename(file)}  ${(done / 1e9).toFixed(2)} / ${(total / 1e9).toFixed(2)} GB\r`);
    }
  });
  await pipeline(body, createWriteStream(part, { flags: res.status === 206 ? "a" : "w" }));
  renameSync(part, file);
}

/**
 * The start script. Flags, each measured or needed on this laptop:
 * --listen 127.0.0.1   this computer only; the imagegen service is the only door
 * (no --disable-auto-launch: ComfyUI opens the browser on the Interya workflow, ui.mjs; add it
 *  when starting for the batch only: start-comfy.bat --disable-auto-launch)
 * --fast fp8_matrix_mult   the RTX 4000 Ada multiplies FP8 in hardware (see bench)
 * --reserve-vram 0.8   leaves the screen and the browser their share of the 12 GB
 * --preview-method none   no live previews: nobody watches, and they cost time
 */
function writeStart() {
  const bat = [
    "@echo off",
    "rem written by scripts/imagegen/install.mjs: run it again rather than editing this file",
    `cd /d "${portable}"`,
    ".\\python_embeded\\python.exe -s ComfyUI\\main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --preview-method none --reserve-vram 0.8 --fast fp8_matrix_mult %*",
    "",
  ].join("\r\n");
  writeFileSync(join(o.home, "start-comfy.bat"), bat);
}
