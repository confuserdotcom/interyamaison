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
import { placePrompt } from "./place.mjs";

export const WORKFLOW_NAME = "Interya - Place a product";
const [W, H] = SIZES["4:5"];

/**
 * The graph, in ComfyUI's API format, with numeric ids (the page keeps them), and where each
 * node goes on the canvas: [group, row].
 * @param {string} upsamplerSystem  BFL's instructions for the prompt upsampler (read from ComfyUI)
 */
export function placeWorkflow(upsamplerSystem) {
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
  // 2. where and how big (pixels on the 912 x 1136 picture)
  const width = add("Product width (px)", "PrimitiveInt", { value: 300 }, 1, 0);
  const x = add("Left edge (px)", "PrimitiveInt", { value: Math.round((W - 300) / 2) }, 1, 1);
  const y = add("Top edge (px)", "PrimitiveInt", { value: 110 }, 1, 2);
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
  const prodScaled = add("Product at its width", "ImageScale", { image: o(trim, 0), upscale_method: "lanczos", width: o(width), height: 0, crop: "disabled" }, 2, 6);
  const size = add("Product size", "GetImageSize", { image: o(prodScaled) }, 2, 6.5);
  const maskImg = add("Mask as picture", "MaskToImage", { mask: o(trim, 1) }, 2, 7);
  const maskFit = add("Mask at the product's size", "ImageScale", { image: o(maskImg), upscale_method: "bilinear", width: o(size, 0), height: o(size, 1), crop: "disabled" }, 2, 8);
  const mask = add("Product mask", "ImageToMask", { image: o(maskFit), channel: "red" }, 2, 9);
  const comp = add("Product on the wall", "ImageCompositeMasked", { destination: o(roomFit), source: o(prodScaled), x: o(x), y: o(y), resize_source: false, mask: o(mask) }, 2, 10);
  const white = add("White card", "EmptyImage", { width: o(size, 0), height: o(size, 1), batch_size: 1, color: 0xffffff }, 2, 11);
  const look = add("Product alone, on white", "ImageCompositeMasked", { destination: o(white), source: o(prodScaled), x: 0, y: 0, resize_source: false, mask: o(mask) }, 2, 12);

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
  const shrink = add("Mask edge, pulled in 1 px", "GrowMask", { mask: o(mask), expand: -1, tapered_corners: true }, 4, 1);
  const shrinkImg = add("Mask edge as picture", "MaskToImage", { mask: o(shrink) }, 4, 2);
  const soft = add("Mask edge, softened", "ImageBlur", { image: o(shrinkImg), blur_radius: 1, sigma: 1 }, 4, 3);
  const softMask = add("Soft mask", "ImageToMask", { image: o(soft), channel: "red" }, 4, 4);
  const final = add("Product kept exact", "ImageCompositeMasked", { destination: o(raw), source: o(prodScaled), x: o(x), y: o(y), resize_source: false, mask: o(softMask) }, 4, 5);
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

async function main() {
  const { open, sleep } = await import("../e2e/browser.mjs");
  const comfy = comfyClient();
  const ready = await comfy.ready();
  if (!ready.ok) throw new Error(`start C:\\ai\\start-comfy.bat first (${ready.why})`);
  // the workflow uses the extension's node: ComfyUI loads it only when it starts
  installExtension();
  if (!(await comfy.json("/object_info/InteryaTrimToProduct"))?.InteryaTrimToProduct) {
    throw new Error("the Interya extension is installed now: restart ComfyUI (close its window, run C:\\ai\\start-comfy.bat), then run this again");
  }
  const ctx = await GRAPHS["flux3-klein"].prepare(comfy.json);
  const { graph, at } = placeWorkflow(ctx.upsamplerSystem);

  const b = await open(1800, 1100);
  try {
    await b.go(comfy.url, { wait: 4000 });
    for (let i = 0; i < 60 && !(await b.ev("!!(window.app && window.app.graph && window.LiteGraph)")); i++) await sleep(500);
    // the page lays out and saves the workflow: its own format, written by its own code
    const saved = await b.ev(`(async () => {
      const app = window.app, LG = window.LiteGraph;
      await app.loadApiJson(${JSON.stringify(graph)}, ${JSON.stringify(WORKFLOW_NAME)});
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
      note.widgets[0].value = ${JSON.stringify(HOW_TO)};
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

    const res = await fetch(`${comfy.url}/api/userdata/${encodeURIComponent(`workflows/${WORKFLOW_NAME}.json`)}?overwrite=true`, { method: "POST", body: saved });
    if (!res.ok) throw new Error(`ComfyUI refused to save the workflow: ${res.status}`);

    // a picture of it, to see the layout
    await b.ev(`(() => { const c = window.app.canvas; c.ds.scale = 0.65; c.ds.offset = [110, 95]; c.setDirty(true, true); return true; })()`);
    await sleep(800);
    const shot = await b.send("Page.captureScreenshot", { format: "png" });
    writeFileSync("C:\\ai\\interya-workflow.png", Buffer.from(shot.data, "base64"));
  } finally {
    b.close?.();
  }

  console.log(`saved "${WORKFLOW_NAME}" in ComfyUI's workflows (checked: it queues the graph built here)
picture of it: C:\\ai\\interya-workflow.png
ComfyUI opens on this workflow from now on`);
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
