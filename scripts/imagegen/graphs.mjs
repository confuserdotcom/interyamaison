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
    latent: node("EmptySD3LatentImage", { width, height, batch_size: 1 }),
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

const node = (class_type, inputs) => ({ class_type, inputs });

export const GRAPHS = {
  "qwen-edit-2511": { label: "Qwen-Image-Edit-2511 FP8 + Lightning 4-step", maxRefs: QWEN_MAX_REFS, build: qwenEdit },
};
