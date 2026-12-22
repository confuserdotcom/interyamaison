/**
 * The image studio from the terminal, without the service running:
 *
 *   node scripts/imagegen/cli.mjs health
 *   node scripts/imagegen/cli.mjs doctor                     check ComfyUI has every node and model file the graphs use
 *   node scripts/imagegen/cli.mjs cutout --in photo.jpg --out product.png [--fill hull]   transparent background (BiRefNet, on this GPU);
 *                                                     --fill hull for organic mirrors: the remover sees through glass
 *   node scripts/imagegen/cli.mjs cutout --in tight-crop.jpg --shape ellipse|capsule|rect|frame|glow|fill --out product.png   no GPU: exact for known shapes; frame: an organic brass-framed mirror; glow: a backlit mirror (LED halo); fill: a bare-edged mirror on a plain wall, even wavy
 *   node scripts/imagegen/cli.mjs cutout --in photo.jpg --mask mask.png --out product.png               a hand-made mask, white = product
 *   node scripts/imagegen/cli.mjs edit  --ref room.jpg --ref mirror.png --prompt "..." [--aspect 4:5] [--seed 1] [--backend auto|local|gemini] --out out.png
 *   node scripts/imagegen/cli.mjs place --room room.jpg --product mirror.png --box 0.35,0.18,0.3 [--look whole-mirror.png] [--what "round brass mirror"] [--prompt "..."] --out out.png
 *
 *   node scripts/imagegen/cli.mjs wall  --room room.png     a page to click a wall seen at an angle: its shoot-list entry
 *   node scripts/imagegen/cli.mjs refinish --in cutout.png --colour "#2b2420" --out black.png   the same brass frame in another finish (no GPU)
 *
 * `--box x,y,w` is the product's top-left corner and width, as fractions of the room picture.
 * `place` also writes <out>-raw.png (the model's picture before the product is put back) and
 * <out>-comp.png (what the model was given), to see what the model did.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { backends, chain, settings } from "./config.mjs";
import { comfyClient } from "./comfy.mjs";
import { CUTOUT_MODEL, cutout, cutoutBy, cutoutGraph } from "./cutout.mjs";
import { checkAsk, generate } from "./engine.mjs";
import { GRAPHS } from "./graphs.mjs";
import { refinish } from "./finish.mjs";
import { place } from "./place.mjs";
import { writeWallPage } from "./wallpick.mjs";

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

function parse(argv) {
  const o = { _: [], ref: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) o._.push(a);
    else if (a === "--ref") o.ref.push(argv[++i]);
    else o[a.slice(2)] = argv[++i];
  }
  return o;
}

export function readPicture(file) {
  const mime = MIME[extname(file).toLowerCase()];
  if (!mime) throw new Error(`${file}: use a .png, .jpg or .webp picture`);
  return { bytes: new Uint8Array(readFileSync(file)), mime };
}

async function main() {
  const o = parse(process.argv.slice(2));
  const s = settings();
  const all = backends(s);
  const cmd = o._[0];

  if (cmd === "health") {
    for (const b of all) console.log(`${b.id.padEnd(7)} ${b.model.padEnd(48)} ${JSON.stringify(await b.ready())}`);
    if (!s.geminiKey) console.log("gemini  off: set GEMINI_API_KEY to turn the cloud fallback on");
    return;
  }

  if (cmd === "doctor") return doctor(s);

  if (cmd === "wall") {
    if (!o.room) throw new Error("--room is required");
    const file = writeWallPage(o.room);
    console.log(`wrote   ${file}: click the wall there, then paste its line into the shoot list's "rooms"`);
    if (process.platform === "win32") (await import("node:child_process")).spawn("cmd", ["/c", "start", "", file], { detached: true, stdio: "ignore" }).unref();
    return;
  }

  if (cmd === "refinish") {
    if (!o.in || !o.out || !o.colour) throw new Error("--in, --colour and --out are required");
    writeFileSync(o.out, await refinish(readFileSync(o.in), o.colour));
    console.log(`wrote   ${o.out}: look at the frame before using it`);
    return;
  }

  if (cmd === "cutout") {
    if (!o.in || !o.out) throw new Error("--in and --out are required");
    const t0 = Date.now();
    const r = o.shape || o.mask
      ? await cutoutBy(readPicture(o.in), { shape: o.shape, mask: o.mask ? readPicture(o.mask) : undefined })
      : await cutout(readPicture(o.in), comfyClient({ url: s.comfyUrl }), { fill: o.fill === "hull" ? "hull" : undefined });
    writeFileSync(o.out, r.picture.bytes);
    console.log(`wrote   ${o.out} in ${((Date.now() - t0) / 1000).toFixed(1)} s, product covers ${(r.coverage * 100).toFixed(0)} % of the photo: check the edges before using it`);
    return;
  }

  if (cmd === "edit") {
    if (!o.out) throw new Error("--out is required");
    const ask = checkAsk({ prompt: o.prompt, refs: o.ref.map(readPicture), aspect: o.aspect, seed: o.seed === undefined ? undefined : Number(o.seed) });
    const r = await generate(ask, chain(s, all, o.backend));
    writeFileSync(o.out, r.picture.bytes);
    report(r, o.out);
    return;
  }

  if (cmd === "place") {
    if (!o.out || !o.room || !o.product || !o.box) throw new Error("--room, --product, --box and --out are required");
    const [x, y, w] = o.box.split(",").map(Number);
    const r = await place({ room: readPicture(o.room), product: readPicture(o.product), look: o.look ? readPicture(o.look) : undefined, box: { x, y, w }, what: o.what, prompt: o.prompt, aspect: o.aspect, seed: o.seed === undefined ? undefined : Number(o.seed) }, chain(s, all, o.backend));
    const stem = o.out.replace(/\.png$/i, "");
    writeFileSync(o.out, r.picture.bytes);
    writeFileSync(`${stem}-raw.png`, r.raw);
    writeFileSync(`${stem}-comp.png`, r.comp);
    report(r, o.out);
    console.log(`drift   ${r.drift}${r.driftWarn ? "  <- the model changed the product a lot: look before using it" : ""}`);
    return;
  }

  console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
  process.exitCode = 1;
}

function report(r, out) {
  console.log(`wrote   ${out}\nby      ${r.backend} (${r.model}) in ${(r.ms / 1000).toFixed(1)} s`);
  for (const why of r.skipped) console.log(`skipped ${why}`);
}

/** asks the running ComfyUI whether it has every node class and model file our graphs use */
async function doctor(s) {
  const get = async (p) => (await fetch(`${s.comfyUrl}${p}`, { signal: AbortSignal.timeout(10_000) })).json();
  const info = await get("/object_info");
  let bad = 0;
  for (const [id, g] of Object.entries(GRAPHS)) {
    const missing = [];
    let ctx = {};
    if (g.prepare) {
      try {
        ctx = await g.prepare(get);
      } catch (e) {
        missing.push(String(e.message ?? e));
        ctx = { upsamplerSystem: "-" };
      }
    }
    const graph = g.build({ prompt: "x", images: ["a.png"], width: 1024, height: 1024, seed: 1, ctx });
    const files = { UNETLoader: ["unet_name", "diffusion_models"], CLIPLoader: ["clip_name", "text_encoders"], VAELoader: ["vae_name", "vae"] };
    for (const n of Object.values(graph)) {
      if (!info[n.class_type]) { missing.push(`node ${n.class_type}`); continue; }
      const f = files[n.class_type];
      if (f) {
        const have = await get(`/models/${f[1]}`);
        if (!have.includes(n.inputs[f[0]])) missing.push(`file ${f[1]}/${n.inputs[f[0]]}`);
      }
    }
    // a model that is not the one in use, and only lacks its files, is simply not installed
    const optional = id !== s.localModel && missing.every((m) => m.startsWith("file "));
    if (optional && missing.length) {
      console.log(`${id.padEnd(16)} not installed (optional: npm run imagegen:install -- --set ${id})`);
      continue;
    }
    console.log(`${id.padEnd(16)} ${missing.length ? `MISSING ${missing.join(", ")}` : "ready"}`);
    bad += missing.length;
  }
  const cut = [];
  for (const n of Object.values(cutoutGraph("a.png"))) if (!info[n.class_type]) cut.push(`node ${n.class_type}`);
  if (!(await get("/models/background_removal")).includes(CUTOUT_MODEL)) cut.push(`file background_removal/${CUTOUT_MODEL}`);
  console.log(`${"cutout".padEnd(16)} ${cut.length ? `MISSING ${cut.join(", ")}` : "ready"}`);
  bad += cut.length;
  const wf = await fetch(`${s.comfyUrl}/api/userdata/${encodeURIComponent("workflows/Interya - Place a product.json")}`);
  console.log(`${"page workflow".padEnd(16)} ${wf.ok ? "ready" : "not saved yet: npm run imagegen:ui"}`);
  process.exitCode = bad ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  });
}
