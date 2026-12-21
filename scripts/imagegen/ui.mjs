/**
 * The ComfyUI workflow to place a product by hand: open ComfyUI and it is there, as boxes and
 * wires, to see and control. Same model, same instruction and same "product kept exact" as the
 * batch (place.mjs), done inside ComfyUI with its own nodes.
 *
 *   npm run imagegen:ui        (ComfyUI must be running: C:\ai\start-comfy.bat)
 *
 * It builds the graph here, lets ComfyUI's own page turn it into a saved workflow (laid out in
 * numbered groups, with a note on how to use it), checks that the saved workflow queues exactly
 * the graph built here, saves it in ComfyUI's workflows, and installs a small extension that
 * opens it when ComfyUI starts on an empty or stock canvas. Run it again after a ComfyUI update.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { comfyClient } from "./comfy.mjs";
import { CUTOUT_MODEL } from "./cutout.mjs";
import { SIZES } from "./engine.mjs";
import { FLUX_STEPS, FLUX_UPSAMPLE, GRAPHS } from "./graphs.mjs";
import sharp from "sharp";
import { layerOnWall, placePrompt } from "./place.mjs";
import { quadFor } from "./sizing.mjs";

export const WORKFLOW_NAME = "Interya - Place a product";
export const WALL_WORKFLOW_NAME = "Interya - Place on an angled wall";
const [W, H] = SIZES["4:5"];

/**
 * The graph, in ComfyUI's API format, with numeric ids (the page keeps them), and where each
 * node goes on the canvas: [group, row].
 * @param {string} upsamplerSystem  BFL's instructions for the prompt upsampler (read from ComfyUI)
 * @param {{ wall?: boolean }} [o]  wall: the piece goes on a wall seen at an angle, described by
 *   the line the wall page gives (wallpick.mjs), at its true width in cm (as the batch's "wall")
 */
export function placeWorkflow(upsamplerSystem, { wall = false } = {}) {
  /** @type {Record<string, { class_type: string, inputs: Record<string, any>, _meta: { title: string } }>} */
  const g = {};
  /** @type {Record<string, [number, number]>} */
  const at = {};
  let n = 0;
  const add = (title, class_type, inputs, group, row) => {
    const id = String(++n);
    g[id] = { class_type, inputs, _meta: { title } };
    at[id] = [group, row];
    return id;
  };
  const o = (id, slot = 0) => [id, slot];

  // 1. your pictures
  const room = add("Room photo", "LoadImage", { image: "example.png" }, 0, 0);
  const product = add("Product: a PNG cutout, or a tight crop of it", "LoadImage", { image: "example.png" }, 0, 1);
  // 2. where and how big: pixels on the 912 x 1136 picture, or the wall page's line and cm
  const width = wall ? null : add("Product width (px)", "PrimitiveInt", { value: 300 }, 1, 0);
  const x = wall ? null : add("Left edge (px)", "PrimitiveInt", { value: Math.round((W - 300) / 2) }, 1, 1);
  const y = wall ? null : add("Top edge (px)", "PrimitiveInt", { value: 110 }, 1, 2);
  const wallLine = wall ? add("The wall (paste the line the wall page gives)", "PrimitiveStringMultiline", { value: "" }, 1, 0) : null;
  const widthCm = wall ? add("Product width (cm)", "PrimitiveFloat", { value: 60 }, 1, 1) : null;
  const auto = add("Remove the product's background automatically (off: use its transparency)", "PrimitiveBoolean", { value: false }, 1, 3);
  const text = add("Instruction (say what the product is)", "PrimitiveStringMultiline", { value: placePrompt("product") }, 1, 4);

  // 3. placing, automatic: the room at the catalogue frame, the product scaled, cut and placed
  const roomFit = add("Room at 4:5", "ImageScale", { image: o(room), upscale_method: "lanczos", width: W, height: H, crop: "center" }, 2, 0);
  const alpha = add("Transparency (a JPG: the whole picture)", "InvertMask", { mask: o(product, 1) }, 2, 1);
  const bgModel = add("Background remover", "LoadBackgroundRemovalModel", { bg_removal_name: CUTOUT_MODEL }, 2, 2);
  const bgMask = add("Remove background", "RemoveBackground", { bg_removal_model: o(bgModel), image: o(product), resolution: 1024 }, 2, 3);
  const pick = add("Which cut", "ComfySwitchNode", { switch: o(auto), on_true: o(bgMask), on_false: o(alpha) }, 2, 4);
  // the width you type is the product's, not its cutout's empty border: as the batch trims
  const trim = add("Trim to the product", "InteryaTrimToProduct", { image: o(product), mask: o(pick), threshold: 10 / 255 }, 2, 5);
  /** the product as placed: its picture, mask and top-left on the canvas */
  let placed;
  if (wall) {
    // bent onto the wall, true to size, on a transparent canvas the picture's size (as the batch)
    const bent = add("Product on the angled wall", "InteryaOnWall", { image: o(trim, 0), mask: o(trim, 1), room: o(room), wall: o(wallLine), width_cm: o(widthCm), width: W, height: H }, 2, 6);
    placed = { source: o(bent, 0), mask: o(bent, 1), x: 0, y: 0 };
  } else {
    const prodScaled = add("Product at its width", "ImageScale", { image: o(trim, 0), upscale_method: "lanczos", width: o(width), height: 0, crop: "disabled" }, 2, 6);
    const size = add("Product size", "GetImageSize", { image: o(prodScaled) }, 2, 6.5);
    const maskImg = add("Mask as picture", "MaskToImage", { mask: o(trim, 1) }, 2, 7);
    const maskFit = add("Mask at the product's size", "ImageScale", { image: o(maskImg), upscale_method: "bilinear", width: o(size, 0), height: o(size, 1), crop: "disabled" }, 2, 8);
    const mask = add("Product mask", "ImageToMask", { image: o(maskFit), channel: "red" }, 2, 9);
    placed = { source: o(prodScaled), mask: o(mask), x: o(x), y: o(y) };
  }
  const comp = add("Product on the wall", "ImageCompositeMasked", { destination: o(roomFit), ...placed, resize_source: false }, 2, 10);
  // what the model studies: the product alone on white, flat even on an angled wall (as the batch)
  const lookSrc = wall ? { source: o(trim, 0), mask: o(trim, 1) } : { source: placed.source, mask: placed.mask };
  const lookSize = add("Product size", "GetImageSize", { image: lookSrc.source }, 2, 10.7);
  const white = add("White card", "EmptyImage", { width: o(lookSize, 0), height: o(lookSize, 1), batch_size: 1, color: 0xffffff }, 2, 11);
  const look = add("Product alone, on white", "ImageCompositeMasked", { destination: o(white), ...lookSrc, x: 0, y: 0, resize_source: false }, 2, 12);

  // 4. FLUX 3 Klein, automatic: as the batch's graph (graphs.mjs), the same settings
  const unet = add("FLUX 3 Klein", "UNETLoader", { unet_name: "flux3-image-klein-int8-convrot.safetensors", weight_dtype: "default" }, 3, 0);
  const clip = add("Text encoder", "CLIPLoader", { clip_name: "qwen3vl_4b_int8_convrot.safetensors", type: "flux3", device: "default" }, 3, 1);
  const vae = add("Autoencoder", "VAELoader", { vae_name: "flux2-vae.safetensors" }, 3, 2);
  const upClip = add("Prompt upsampler", "CLIPLoader", { clip_name: "qwen3.5_9b_flux3_prompt_upsampler_w4a8.safetensors", type: "flux3", device: "default" }, 3, 3);
  const refs = add("Both pictures", "BatchImagesNode", { "images.image0": o(comp), "images.image1": o(look) }, 3, 4);
  // a connection-only input in this ComfyUI: fed from a text node, as in BFL's workflow
  const system = add("Upsampler instructions (BFL)", "PrimitiveStringMultiline", { value: upsamplerSystem }, 3, 4);
  const ask1 = add("Request, framed", "StringConcatenate", { string_a: FLUX_UPSAMPLE.prefix, string_b: o(text), delimiter: "" }, 3, 5);
  const ask2 = add("Request, framed (end)", "StringConcatenate", { string_a: o(ask1), string_b: FLUX_UPSAMPLE.suffix, delimiter: "" }, 3, 6);
  const up = add("Full scene caption", "TextGenerateV2", {
    clip: o(upClip), "images.image1": o(refs), system_prompt: o(system), prompt: o(ask2),
    max_length: 3584, sampling_mode: "on", "sampling_mode.temperature": 1, "sampling_mode.top_k": 1, "sampling_mode.top_p": 0.95,
    "sampling_mode.min_p": 0, "sampling_mode.repetition_penalty": 1, "sampling_mode.seed": 0, "sampling_mode.presence_penalty": 0,
    thinking: false, use_default_template: true, mtp: "off",
  }, 3, 7);
  const pos = add("Caption", "CLIPTextEncode", { clip: o(clip), text: o(up) }, 3, 8);
  const neg = add("Empty", "CLIPTextEncode", { clip: o(clip), text: "" }, 3, 9);
  const ref = add("References", "ReferenceMultiLatent", { positive: o(pos), negative: o(neg), vae: o(vae), resolution: "keep resolution", "images.image0": o(comp), "images.image1": o(look) }, 3, 10);
  const shift = add("Sampling", "ModelSamplingFlux", { model: o(unet), max_shift: Math.log(FLUX_STEPS), base_shift: Math.log(FLUX_STEPS), width: W, height: H }, 3, 11);
  const sample = add("Make the picture (press Run again for another version)", "KSampler", {
    model: o(shift), positive: o(ref, 0), negative: o(ref, 1), latent_image: o(ref, 2),
    seed: 1, steps: FLUX_STEPS, cfg: 1, sampler_name: "euler", scheduler: "simple", denoise: 1,
  }, 3, 12);
  const decode = add("Decode", "VAEDecode", { samples: o(sample), vae: o(vae) }, 3, 13);

  // 5. the result: the model's picture, then the product's own pixels put back on top
  const raw = add("What the model drew", "ImageScale", { image: o(decode), upscale_method: "lanczos", width: W, height: H, crop: "disabled" }, 4, 0);
  const shrink = add("Mask edge, pulled in 1 px", "GrowMask", { mask: placed.mask, expand: -1, tapered_corners: true }, 4, 1);
  const shrinkImg = add("Mask edge as picture", "MaskToImage", { mask: o(shrink) }, 4, 2);
  const soft = add("Mask edge, softened", "ImageBlur", { image: o(shrinkImg), blur_radius: 1, sigma: 1 }, 4, 3);
  const softMask = add("Soft mask", "ImageToMask", { image: o(soft), channel: "red" }, 4, 4);
  const final = add("Product kept exact", "ImageCompositeMasked", { destination: o(raw), source: placed.source, x: placed.x, y: placed.y, resize_source: false, mask: o(softMask) }, 4, 5);
  add("Before: what the model was given", "PreviewImage", { images: o(comp) }, 4, 6);
  add("The model's picture, before the product is put back", "PreviewImage", { images: o(raw) }, 4, 7);
  add("Result (saved in ComfyUI/output/interya)", "SaveImage", { images: o(final), filename_prefix: "interya/place" }, 4, 8);
  return { graph: g, at };
}

export const GROUPS = [
  { title: "1. Your pictures", color: "#3f789e" },
  { title: "2. Where and how big", color: "#3f789e" },
  { title: "Placing (automatic)", color: "#444444" },
  { title: "FLUX 3 Klein (automatic)", color: "#444444" },
  { title: "3. Result", color: "#3a6b3f" },
];

export const HOW_TO = `## Place a product (Interya)

1. **Room photo**: click *choose file to upload*.
2. **Product**: a PNG cutout (\`npm run imagegen -- cutout\`), or a photo cropped tightly to it. A JPG is taken whole: right for a canvas.
3. **Where and how big**: width, left and top edge, in pixels of the 912 x 1136 result. A 60 cm piece is about 350 px when the photo shows 155 cm of wall.
4. Press **Run**. About 35 s. **Run** again for another version.

The product's own pixels are put back at the end: the model adds only light and shadow.
Mirror glass and products the same colour as the wall: use a PNG cutout, not the automatic remover.

The batch does the same for a whole shoot list: \`npm run imagegen:batch\` (docs/runbooks/imagegen.md).`;

export const WALL_HOW_TO = `## Place a product on an angled wall (Interya)

1. **Room photo**: a room whose wall is seen at an angle.
2. **The wall**: run \`npm run imagegen -- wall --room <the photo>\`, click the wall's corners and where the piece goes, press *Copy*, paste here.
3. **Product**: a PNG cutout, or a photo cropped tightly to it. Its **width in cm**, from the catalogue.
4. Press **Run**. About 35 s. **Run** again for another version.

The product is bent onto the wall at its true size, and its own pixels are put back at the end.
A wall facing the camera: use "Interya - Place a product" (Workflows, on the left).`;

async function main() {
  const { open, sleep } = await import("../e2e/browser.mjs");
  const comfy = comfyClient();
  const ready = await comfy.ready();
  if (!ready.ok) throw new Error(`start C:\\ai\\start-comfy.bat first (${ready.why})`);
  // the workflow uses the extension's node: ComfyUI loads it only when it starts
  installExtension();
  const nodes = await comfy.json("/object_info");
  if (!nodes.InteryaTrimToProduct || !nodes.InteryaOnWall) {
    throw new Error("the Interya extension is installed now: restart ComfyUI (close its window, run C:\\ai\\start-comfy.bat), then run this again");
  }
  await checkWallNode(comfy);
  const ctx = await GRAPHS["flux3-klein"].prepare(comfy.json);
  const kinds = [
    { name: WORKFLOW_NAME, howTo: HOW_TO, wall: false, picture: "C:\\ai\\interya-workflow.png" },
    { name: WALL_WORKFLOW_NAME, howTo: WALL_HOW_TO, wall: true, picture: "C:\\ai\\interya-workflow-wall.png" },
  ];

  const b = await open(1800, 1100);
  try {
    await b.go(comfy.url, { wait: 4000 });
    for (let i = 0; i < 60 && !(await b.ev("!!(window.app && window.app.graph && window.LiteGraph)")); i++) await sleep(500);
    for (const kind of kinds) {
      const { graph, at } = placeWorkflow(ctx.upsamplerSystem, { wall: kind.wall });
      // the page lays out and saves the workflow: its own format, written by its own code
      const saved = await b.ev(`(async () => {
        const app = window.app, LG = window.LiteGraph;
        await app.loadApiJson(${JSON.stringify(graph)}, ${JSON.stringify(kind.name)});
        const at = ${JSON.stringify(at)}, groups = ${JSON.stringify(GROUPS)};
        // what you touch and the result side by side, the automatic groups further right:
        // left to right on the canvas, groups 1, 2, 5, 3, 4
        const colW = [400, 440, 340, 360, 540], colX = [];
        let left = 0;
        for (const c of [0, 1, 4, 2, 3]) { colX[c] = left; left += colW[c] + 50; }
        // fixed sizes: what you look at is big, the machinery is folded to one line
        const SIZE = { LoadImage: 440, PreviewImage: 330, SaveImage: 600, PrimitiveStringMultiline: 260 };
        const shown = (c, type) => c < 2 || type === "KSampler" || (c === 4 && /PreviewImage|SaveImage/.test(type));
        const ids = Object.keys(at).sort((a, b) => at[a][0] - at[b][0] || at[a][1] - at[b][1]);
        const bottom = [];
        // column 1 starts with the how-to note, so it is the first thing read
        const note = LG.createNode("MarkdownNote");
        note.widgets[0].value = ${JSON.stringify(kind.howTo)};
        note.color = "#432"; note.bgcolor = "#653";
        note.pos = [colX[0] + 10, 70]; note.size = [colW[0] - 20, 330];
        app.graph.add(note);
        const y0 = [70 + 330 + 40, 70, 70, 70, 70];
        for (let c = 0; c < 5; c++) {
          let y = y0[c];
          for (const id of ids.filter((i) => at[i][0] === c)) {
            const node = app.graph.getNodeById(Number(id));
            if (shown(c, node.type)) {
              node.size = [colW[c] - 20, SIZE[node.type] ?? node.computeSize()[1]];
              node.pos = [colX[c] + 10, y];
              y += node.size[1] + 46;
            } else {
              node.size = [colW[c] - 20, node.computeSize()[1]];
              node.collapse(true);
              node.pos = [colX[c] + 10, y];
              y += 40;
            }
          }
          bottom[c] = y;
        }
        for (const [c, gdef] of groups.entries()) {
          const grp = new LG.LGraphGroup(gdef.title, gdef.color);
          grp.pos = [colX[c], 20]; grp.size = [colW[c], bottom[c] - 10];
          app.graph.add(grp);
        }
        app.graph.setDirtyCanvas(true, true);
        const wf = app.graph.serialize();
        // the view it opens at, saved in the workflow: groups 1, 2 and the result, readable (below
        // about 60 % ComfyUI stops drawing text)
        wf.extra = { ...(wf.extra ?? {}), ds: { scale: 0.65, offset: [110, 95] } };
        return JSON.stringify(wf);
      })()`);
      if (!saved) throw new Error(`the page could not build the workflow: ${b.errors.join(" | ")}`);

      // the saved workflow must queue exactly the graph built here: reload it and compare
      const back = await b.ev(`(async () => {
        await window.app.loadGraphData(JSON.parse(${JSON.stringify(saved)}));
        return JSON.stringify((await window.app.graphToPrompt()).output);
      })()`);
      const problems = compare(graph, JSON.parse(back));
      if (problems.length) throw new Error(`the saved workflow differs from the graph built here:\n  ${problems.join("\n  ")}`);

      const res = await fetch(`${comfy.url}/api/userdata/${encodeURIComponent(`workflows/${kind.name}.json`)}?overwrite=true`, { method: "POST", body: saved });
      if (!res.ok) throw new Error(`ComfyUI refused to save the workflow: ${res.status}`);

      // a picture of it, to see the layout
      await b.ev(`(() => { const c = window.app.canvas; c.ds.scale = 0.65; c.ds.offset = [110, 95]; c.setDirty(true, true); return true; })()`);
      await sleep(800);
      const shot = await b.send("Page.captureScreenshot", { format: "png" });
      writeFileSync(kind.picture, Buffer.from(shot.data, "base64"));
      console.log(`saved "${kind.name}" in ComfyUI's workflows (checked: it queues the graph built here); picture of it: ${kind.picture}`);
    }
  } finally {
    b.close?.();
  }

  console.log(`ComfyUI opens on "${WORKFLOW_NAME}" from now on; the other is under Workflows`);
}

/**
 * The angled-wall node (Python, in the extension) must bend a product exactly as the batch does
 * (sizing.mjs quadFor, place.mjs layerOnWall): both run on the same test pictures, compared.
 */
async function checkWallNode(comfy) {
  const [W, H] = SIZES["4:5"];
  // a room of another shape than the picture, so the crop to 4:5 is part of the test
  const room = await sharp({ create: { width: 1200, height: 1000, channels: 3, background: "#b0a898" } }).png().toBuffer();
  // a detailed product (fine stripes and a gradient: a different resampler or a shift shows, as
  // on a painting) with an empty border (so the trim shows too), large, so it is shrunk as a
  // real product photo is
  const pw = 900, ph = 1200, px = Buffer.alloc(pw * ph * 4);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const inside = x >= 40 && y >= 40 && x < pw - 40 && y < ph - 40;
    const stripe = (Math.floor(x / 6) + Math.floor(y / 9)) % 2 ? 230 : 30;
    px.set([stripe, (y * 255) / ph, (x * 255) / pw, inside ? 255 : 0], (y * pw + x) * 4);
  }
  const product = await sharp(px, { raw: { width: pw, height: ph, channels: 4 } }).png().toBuffer();
  const wall = { photo: "room.png", wall: { corners: [[0.1, -0.05], [0.9, 0.1], [0.9, 0.8], [0.1, 0.95]], cm: [300, 260] }, hang: [0.45, 0.4] };

  const t = (await sharp(product).trim().toBuffer({ resolveWithObject: true })).info;
  const quad = quadFor(/** @type {any} */ (wall), 1200, 1000, "4:5", 60, t.width, t.height);
  const js = await sharp((await layerOnWall({ bytes: new Uint8Array(product), mime: "image/png" }, quad, W, H)).layer).raw().toBuffer();

  const roomName = await comfy.upload({ bytes: new Uint8Array(room), mime: "image/png" });
  const productName = await comfy.upload({ bytes: new Uint8Array(product), mime: "image/png" });
  const graph = {
    1: { class_type: "LoadImage", inputs: { image: roomName } },
    2: { class_type: "LoadImage", inputs: { image: productName } },
    3: { class_type: "InvertMask", inputs: { mask: ["2", 1] } },
    4: { class_type: "InteryaTrimToProduct", inputs: { image: ["2", 0], mask: ["3", 0], threshold: 10 / 255 } },
    5: { class_type: "InteryaOnWall", inputs: { image: ["4", 0], mask: ["4", 1], room: ["1", 0], wall: JSON.stringify(wall), width_cm: 60, width: W, height: H } },
    // JoinImageWithAlpha takes a LoadImage-style mask (1 = transparent)
    6: { class_type: "InvertMask", inputs: { mask: ["5", 1] } },
    7: { class_type: "JoinImageWithAlpha", inputs: { image: ["5", 0], alpha: ["6", 0] } },
    8: { class_type: "PreviewImage", inputs: { images: ["7", 0] } },
  };
  const py = await sharp(Buffer.from((await comfy.run(graph)).bytes)).ensureAlpha().raw().toBuffer();

  let both = 0, either = 0, rgb = 0, n = 0;
  for (let i = 0; i < W * H * 4; i += 4) {
    const a = js[i + 3] > 127, b = py[i + 3] > 127;
    if (a || b) either++;
    if (a && b) {
      both++;
      for (let c = 0; c < 3; c++) rgb += Math.abs(js[i + c] - py[i + c]);
      n += 3;
    }
  }
  const overlap = both / Math.max(1, either);
  const colour = rgb / Math.max(1, n);
  // measured on 21 Dec 2026, Lanczos on both sides: see the runbook
  if (either < 1000 || overlap < 0.98 || colour > 4) {
    throw new Error(`the angled-wall node does not bend the product as the batch does: overlap ${overlap.toFixed(3)}, colour ${colour.toFixed(2)} of 255`);
  }
  console.log(`angled-wall node matches the batch: overlap ${overlap.toFixed(3)}, colour difference ${colour.toFixed(2)} of 255`);
}

/** every node of `want` is in `got` with the same class and the same inputs */
export function compare(want, got) {
  const out = [];
  for (const [id, n] of Object.entries(want)) {
    const m = got[id];
    if (!m) { out.push(`node ${id} (${n.class_type}) is missing`); continue; }
    if (m.class_type !== n.class_type) out.push(`node ${id}: ${m.class_type} instead of ${n.class_type}`);
    for (const [k, v] of Object.entries(n.inputs)) {
      if (JSON.stringify(m.inputs[k]) !== JSON.stringify(v) && !(k === "seed" && typeof m.inputs[k] === "number")) {
        out.push(`node ${id} (${n.class_type}) ${k}: ${JSON.stringify(m.inputs[k])?.slice(0, 60)} instead of ${JSON.stringify(v).slice(0, 60)}`);
      }
    }
  }
  return out;
}

/** the extension that opens the workflow at start, in ComfyUI's custom_nodes */
function installExtension(root = "C:\\ai\\ComfyUI_windows_portable\\ComfyUI") {
  const dir = join(root, "custom_nodes", "interya_studio");
  mkdirSync(join(dir, "web"), { recursive: true });
  const src = fileURLToPath(new URL("./comfy-extension/", import.meta.url));
  copyFileSync(join(src, "__init__.py"), join(dir, "__init__.py"));
  copyFileSync(join(src, "web", "interya.js"), join(dir, "web", "interya.js"));
  if (!existsSync(join(dir, "web", "interya.js"))) throw new Error(`could not install the extension in ${dir}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.CHROME && process.platform === "win32") process.env.CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  main().then(() => process.exit(0), (e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
}
