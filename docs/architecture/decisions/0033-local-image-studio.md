# 0033. Catalogue pictures made locally on a personal laptop: ComfyUI with an open model, no link to the admin

- Status: Accepted
- Date: 2026-12-21
- Decided by: the laptop's owner (a developer, not the atelier), on research and on measurements made on the laptop
- Linear: CON-401

## Context

The admin's studio pictures (docs/ai.md) are made by a cloud provider, which costs credits on every shot. Cloud models also redraw our products: a mirror's frame or a neon's lettering comes back slightly changed, and the piece shown is then not the piece sold.

The laptop is a developer's own machine, **not the atelier's**. It makes catalogue pictures when its owner chooses to, and it is not a service the atelier can call. It is a Dell with an **RTX 4000 Ada Laptop GPU (12 GB, FP8 in hardware, no NVFP4)**, 64 GB of DDR5 and an i9-13950HX, on Windows 11. The user folder holds a non-ASCII letter (`C:\Users\DELLÎ9`), which breaks many Python tools. The system Python is 3.15, for which PyTorch publishes no wheels.

What has to work:
1. **Product consistency first.** The product in the picture must be the product sold.
2. **Photo quality** for product pages: a real-looking room and real-looking light.
3. **Automation:** callable without a person at the screen, and later from the admin.
4. **Local first:** pictures are made on this laptop. A Gemini fallback exists for its owner, off unless they set a key.

## Options

### Model (open weights, editing from reference pictures, December 2026)

| Model | Licence for a business | Fits 12 GB | Notes |
|---|---|---|---|
| **Qwen-Image-Edit-2511** (Alibaba, Dec 2025) | Apache-2.0, ungated | FP8 20 GB, run with part of it in RAM | Up to 3 references. 4-step Lightning distillation. The largest ecosystem of LoRAs and workflows |
| **FLUX 3 Image Klein** (BFL, Oct 2026) | FLUX Kommunity: commercial outputs only under US$5M revenue, outputs reviewed and marked as AI. Gated | int8 5.8 GB + int8 encoder 4.9 GB | Up to 10 references. Higher on the AA editing board (1063). BFL says a prompt upsampler is required (another 6.7 GB) |
| Qwen-Image-2.1 (Sep 2026) | Non-commercial | – | Turned down: licence |
| Fibo 2.0 (Bria) | Non-commercial, paid licence | ~24–32 GB | Turned down: licence, size |
| H3-Image (MiniMax), best open on the AA editing board | Revenue cap, regional exclusions | 24 GB and up | Turned down: does not fit |
| FLUX.2 [dev] 32B / FLUX.2 [klein] 4B | – | too big / fits | Turned down: too big, or clearly weaker (AA 934) |

The best closed models (GPT Image 2.6, Nano Banana 3, MAI-Image-2.7) still lead the best open model by about 90 Elo on the AA editing board. That gap is the reason for the Gemini fallback, and for keeping cloud models available for hard shots.

### Runtime

1. **ComfyUI portable v0.49.0.** It ships its own Python, PyTorch and CUDA, so the system Python is never touched. It has native FP8 and int8, moves weights between RAM and VRAM by itself, and its HTTP API takes a graph and returns a picture. Both candidate models are supported, and BFL publishes ComfyUI workflows for Klein.
2. Diffusers in a Python environment. It needs its own Python (3.12 or 3.13), and memory has to be managed by hand. It offers nothing ComfyUI lacks for this.
3. Nunchaku (4-bit SVDQuant kernels): faster in principle, but the last stable release is from January 2026, and its wheels are built for older PyTorch versions. Turned down as a dependency that is not kept up.
4. GGUF (ComfyUI-GGUF): last change January 2026, slower than native FP8 on a GPU with FP8 cores. Not needed.

## Decision

1. **Runtime: ComfyUI portable**, installed by `npm run imagegen:install` in `C:\ai` (ASCII path, outside the repo). It listens on this computer only. Flags: `--fast fp8_matrix_mult` (the GPU's FP8 cores), `--reserve-vram 0.8` (the screen and the browser keep their share), and no previews.
2. **Model today: Qwen-Image-Edit-2511, FP8 with the 4-step Lightning merge**, because it is Apache-2.0, needs no account and no licence to accept, and fits through RAM offload. The FP8 text encoder is Qwen2.5-VL-7B.
3. **FLUX 3 Image Klein (int8) is the planned second model,** to be measured against Qwen on the same bench as soon as the owner accepts its licence on Hugging Face. The graph and the install set (`--set flux3-klein`) are ready to be added. The owner chooses the default on the two benches' pictures. Its licence obliges us to review outputs and to mark them as AI-made; the admin's "keep or set aside" step already does the review.
4. **Product kept exact (`place`).** The real product cutout is put on the room, and the model is asked for light and shadow only. Then the product's own pixels are put back on top, so frame, lettering and colour are the real ones. `drift` measures how much the model had changed the product (0 to 1). Above 0.12 it is flagged for a person. A mirror's glass can be left transparent in the cutout, so the model paints the room's reflection while the frame stays locked.
5. **One door, with a fallback:** `scripts/imagegen/server.mjs` (`npm run imagegen:serve`, 127.0.0.1:8790) has the same shape as the site's `ImageAI.edit` (prompt, references, aspect). In `auto` mode it tries the GPU first. It moves to Gemini (`GEMINI_API_KEY`) when ComfyUI does not answer, runs out of memory, fails or takes over 5 minutes. A refusal is not passed on to Gemini, so credits are not spent to hear it twice. Every answer lists the backends it skipped and why, so a fallback is never silent.
6. **No link to the admin, on purpose.** The laptop belongs to a developer, not to the atelier, so nothing in the site or the admin can send it work: there is no worker, no open port, and no queue it reads. The service listens on this computer only. The laptop's owner runs it by hand to make catalogue pictures, and the pictures enter the catalogue through the normal photo pipeline (picture checks, hashed uploads, ADR 0013). The admin's own studio keeps its cloud providers (docs/ai.md). If the atelier wants pictures made on its own machine one day, that is a new decision, with its own ADR.
7. **Gemini only on the laptop owner's say-so.** The fallback runs only when a `GEMINI_API_KEY` is set in this laptop's own `.env.local`, which is off by default. With no key, or with `IMAGEGEN_BACKEND=local`, every picture is made on the GPU or not at all.

## Measured on the laptop

Filled in from `npm run imagegen:bench` (see the CON-401 hand-over for the run and its pictures).

## Consequences

- Pictures made on the laptop cost nothing per shot. Nothing reaches a cloud provider unless the laptop's owner sets a key.
- About 31 GB of models and 6 GB of ComfyUI live in `C:\ai`. Neither is in the repo, and both are rebuilt by one command.
- A ComfyUI update can rename nodes. `npm run imagegen -- doctor` checks every node and model file our graphs use against the running ComfyUI, and `imagegen.test.ts` pins the graph's shape.
- Changing model is a new graph in `graphs.mjs` plus a set in `models.json`. Callers do not change.
