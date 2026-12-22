/**
 * ComfyUI graphs (API format), one per local model. Each takes the uploaded reference names,
 * the output size and a seed, and returns the graph to queue. File names match what
 * install.mjs downloads (models.json); change both together.
 *
 * Node names and inputs were read from this ComfyUI's /object_info (v0.49.0). When ComfyUI is
 * updated, `node scripts/imagegen/cli.mjs doctor` checks them again.
 */

/** reference pictures one graph accepts: TextEncodeQwenImageEditPlus has three image inputs */
export const QWEN_MAX_REFS = 3;

/**
 * Qwen-Image-Edit-2511 (Apache-2.0), FP8 weights with the 4-step Lightning distillation merged
 * in. The first reference is the base picture (the room, or the composite in place mode); the
 * others are extra views of the product. 4 steps at cfg 1 is what the distillation is for.
 */
function qwenEdit({ prompt, images, width, height, seed }) {
  const g = {
    unet: node("UNETLoader", { unet_name: "qwen_edit_2511_fp8_lightning4.safetensors", weight_dtype: "default" }),
    clip: node("CLIPLoader", { clip_name: "qwen_2.5_vl_7b_fp8_scaled.safetensors", type: "qwen_image", device: "default" }),
    vae: node("VAELoader", { vae_name: "qwen_image_vae.safetensors" }),
    shift: node("ModelSamplingAuraFlow", { model: ["unet", 0], shift: 3.1 }),
    norm: node("CFGNorm", { model: ["shift", 0], strength: 1 }),
    pos: node("TextEncodeQwenImageEditPlus", { clip: ["clip", 0], vae: ["vae", 0], prompt }),
    // 2511 was trained with the reference latents on timestep zero; without this it drifts
    posRef: node("FluxKontextMultiReferenceLatentMethod", { conditioning: ["pos", 0], reference_latents_method: "index_timestep_zero" }),
    neg: node("ConditioningZeroOut", { conditioning: ["pos", 0] }),
    // the canvas the reference is seen at (qwenCanvas): the answer lines up with the input
    latent: node("EmptySD3LatentImage", { width: qwenCanvas(width, height)[0], height: qwenCanvas(width, height)[1], batch_size: 1 }),
    sample: node("KSampler", {
      model: ["norm", 0], positive: ["posRef", 0], negative: ["neg", 0], latent_image: ["latent", 0],
      seed, steps: 4, cfg: 1, sampler_name: "euler", scheduler: "simple", denoise: 1,
    }),
    decode: node("VAEDecode", { samples: ["sample", 0], vae: ["vae", 0] }),
    save: node("SaveImage", { images: ["decode", 0], filename_prefix: "imagegen/out" }),
  };
  images.slice(0, QWEN_MAX_REFS).forEach((name, i) => {
    g[`img${i + 1}`] = node("LoadImage", { image: name });
    g.pos.inputs[`image${i + 1}`] = [`img${i + 1}`, 0];
  });
  return g;
}

/**
 * FLUX 3 Image Klein (FLUX Kommunity licence, see models.json), int8, following BFL's own
 * workflow (flux3_klein_int8_mi2i.json): the prompt upsampler (a 9B LLM) first rewrites the
 * request into the full scene caption the model was trained on, looking at the references;
 * then 16 steps at cfg 1, shift ln(16), references through ReferenceMultiLatent.
 * The upsampler's instructions are BFL's text: they are read from the installed workflow at
 * run time (prepareFlux), never copied into this repo.
 */
const FLUX_WORKFLOW = "flux3_klein_int8_mi2i.json";
export const FLUX_STEPS = 16;
/** how BFL's workflow frames a request for the upsampler (ui.mjs uses the same words) */
export const FLUX_UPSAMPLE = { prefix: "Reference images follow in order (the first image, the second image, ...).\nUser request: ", suffix: "\nOutput the caption." };

function fluxKlein({ prompt, images, width, height, seed, ctx }) {
  if (!ctx?.upsamplerSystem) throw new Error("FLUX 3 Klein needs its workflow installed (npm run imagegen:install -- --set flux3-klein)");
  const g = {
    unet: node("UNETLoader", { unet_name: "flux3-image-klein-int8-convrot.safetensors", weight_dtype: "default" }),
    clip: node("CLIPLoader", { clip_name: "qwen3vl_4b_int8_convrot.safetensors", type: "flux3", device: "default" }),
    vae: node("VAELoader", { vae_name: "flux2-vae.safetensors" }),
    upClip: node("CLIPLoader", { clip_name: "qwen3.5_9b_flux3_prompt_upsampler_w4a8.safetensors", type: "flux3", device: "default" }),
    refs: node("BatchImagesNode", {}),
    // greedy (top_k 1), as BFL's workflow: the same request always gives the same caption
    // TextGenerateV2: TextGenerate is deprecated in ComfyUI 0.49 (nodes_replacements.py maps it here)
    up: node("TextGenerateV2", {
      clip: ["upClip", 0], "images.image1": ["refs", 0], system_prompt: ctx.upsamplerSystem,
      prompt: `${FLUX_UPSAMPLE.prefix}${prompt}${FLUX_UPSAMPLE.suffix}`,
      max_length: 3584, sampling_mode: "on", "sampling_mode.temperature": 1, "sampling_mode.top_k": 1, "sampling_mode.top_p": 0.95,
      "sampling_mode.min_p": 0, "sampling_mode.repetition_penalty": 1, "sampling_mode.seed": seed, "sampling_mode.presence_penalty": 0,
      thinking: false, use_default_template: true, mtp: "off",
    }),
    pos: node("CLIPTextEncode", { clip: ["clip", 0], text: ["up", 0] }),
    neg: node("CLIPTextEncode", { clip: ["clip", 0], text: "" }),
    // references at their own size (comfy.mjs already sized them), and the output canvas is the
    // first reference's own (output 2, empty_latent): the answer lines up with the input
    ref: node("ReferenceMultiLatent", { positive: ["pos", 0], negative: ["neg", 0], vae: ["vae", 0], resolution: "keep resolution" }),
    shift: node("ModelSamplingFlux", { model: ["unet", 0], max_shift: Math.log(FLUX_STEPS), base_shift: Math.log(FLUX_STEPS), width, height }),
    sample: node("KSampler", {
      model: ["shift", 0], positive: ["ref", 0], negative: ["ref", 1], latent_image: ["ref", 2],
      seed, steps: FLUX_STEPS, cfg: 1, sampler_name: "euler", scheduler: "simple", denoise: 1,
    }),
    decode: node("VAEDecode", { samples: ["sample", 0], vae: ["vae", 0] }),
    save: node("SaveImage", { images: ["decode", 0], filename_prefix: "imagegen/out" }),
  };
  images.slice(0, QWEN_MAX_REFS).forEach((name, i) => {
    g[`img${i + 1}`] = node("LoadImage", { image: name });
    g.refs.inputs[`images.image${i}`] = [`img${i + 1}`, 0];
    g.ref.inputs[`images.image${i}`] = [`img${i + 1}`, 0];
  });
  return g;
}

/** reads the upsampler's instructions from BFL's workflow, as installed in ComfyUI */
async function prepareFlux(getJson) {
  const w = await getJson(`/api/userdata/${encodeURIComponent(`workflows/${FLUX_WORKFLOW}`)}`);
  const nodes = [...(w.nodes ?? []), ...(w.definitions?.subgraphs ?? []).flatMap((sg) => sg.nodes ?? [])];
  const text = nodes.map((n) => n.widgets_values?.[0]).find((v) => typeof v === "string" && v.startsWith("You are the prompt upsampler"));
  if (!text) throw new Error(`the upsampler instructions were not found in ${FLUX_WORKFLOW}`);
  return { upsamplerSystem: text };
}

const node = (class_type, inputs) => ({ class_type, inputs });

/**
 * The size TextEncodeQwenImageEditPlus scales a reference to (ComfyUI nodes_qwen.py: one
 * megapixel, sides rounded to 8). The output canvas must be this same size: when it is not
 * (912 x 1136 asked, 920 x 1144 seen), the model redraws the scene 1 % larger and a product
 * put back on top shows a ghost of itself. Measured on our first 4:5 shoot.
 */
export function qwenCanvas(width, height) {
  const s = Math.sqrt((1024 * 1024) / (width * height));
  return [Math.round((width * s) / 8) * 8, Math.round((height * s) / 8) * 8];
}

export const GRAPHS = {
  "qwen-edit-2511": { label: "Qwen-Image-Edit-2511 FP8 + Lightning 4-step", maxRefs: QWEN_MAX_REFS, build: qwenEdit },
  "flux3-klein": { label: "FLUX 3 Image Klein int8 + prompt upsampler", maxRefs: QWEN_MAX_REFS, build: fluxKlein, prepare: prepareFlux },
};
