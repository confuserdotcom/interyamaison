# 0034. Catalogue pictures made locally on a personal laptop: ComfyUI with FLUX 3 Image Klein, no link to the admin

- Status: Accepted
- Date: 2026-12-21
- Decided by: the laptop's owner (a developer, not the atelier), on research, a benchmark and a first real shoot made on the laptop
- Linear: CON-401

## Context

The admin's studio pictures (docs/ai.md) are made by a cloud provider, which costs credits on every shot. Cloud models also redraw our products: a mirror's frame or a neon's lettering comes back slightly changed, and the piece shown is then not the piece sold.

The laptop is a developer's own machine, **not the atelier's**. It makes catalogue pictures when its owner chooses to, and it is not a service the atelier can call. It is a Dell with an **RTX 4000 Ada Laptop GPU (12 GB, FP8 in hardware, no NVFP4)**, 64 GB of DDR5 and an i9-13950HX, on Windows 11. The user folder holds a non-ASCII letter (`C:\Users\DELLÎ9`), which breaks many Python tools. The system Python is 3.15, for which PyTorch publishes no wheels.

What has to work:
1. **Product consistency first.** The product in the picture must be the product sold.
2. **Photo quality** for product pages: a real-looking room and real-looking light.
3. **Automation:** one command makes a whole shoot, without a person at the screen.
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
2. **Model: FLUX 3 Image Klein, int8** (5.8 GB, with its int8 Qwen3-VL-4B text encoder and its w4a8 prompt upsampler, following BFL's own ComfyUI workflow). The owner chose it from the first shoot's pictures, below: 13 of 14 pictures usable against 10 of 14 for Qwen, the room's framing and colours kept, at 34 s a picture. Its licence (FLUX Kommunity) allows commercial use of outputs while yearly revenue is under US$5M, which the atelier is, provided outputs are reviewed and marked as AI-made. The batch makes nothing public: a person keeps or sets aside each picture, and pictures enter the catalogue with `source: "ai"`, which the shop labels (gallery caption, footer: "AI-generated images"). The licence was accepted on Hugging Face by the laptop's owner.
3. **Qwen-Image-Edit-2511 stays installed as the other model** (Apache-2.0, no conditions, FP8 with the 4-step Lightning merge, `IMAGEGEN_LOCAL_MODEL=qwen-edit-2511`). It is 20 % faster and gives LED mirrors a stronger glow, but warms whole rooms and reframes a scene in about one picture in four. If FLUX's licence ever stops fitting, switching is one setting.
4. **Product kept exact (`place`).** The real product cutout is put on the room, and the model is asked for light and shadow only. Then the product's own pixels are put back on top, so frame, lettering and colour are the real ones. `drift` measures how much the model had changed the product (0 to 1). Above 0.12 the picture goes to `check/` for a person. For an LED mirror only the edge is locked, so the glass reflects each room; a thin-framed mirror is locked whole (measured below).
5. **Cutouts.** BiRefNet (MIT) in ComfyUI gives the mask; the mask is applied to the original file, so the product's pixels are the camera's. It is right for paintings and, filled to its outline, for an organic mirror, but it reads a mirror's glass as background and cut out reflections on two of three mirrors. Round, capsule and rectangular pieces are therefore cut by their shape from a tight crop, which is exact and needs no GPU.
6. **True to size and in one command.** A shoot list (kept on the laptop) names product, catalogue size code, photo and rooms; each room is measured once (`widthCm`, `hang`). `npm run imagegen:batch` checks every product, size, photo and room before the GPU starts, never calls a cloud provider, and sorts pictures into `ready/` and `check/`.
7. **A ComfyUI page to control one picture by hand** (CON-406): ComfyUI opens on the workflow "Interya - Place a product". It has the same model, settings and instruction as the batch, and the product's pixels are put back inside ComfyUI. The workflow is built in code (`scripts/imagegen/ui.mjs`) and saved by ComfyUI's own page, with a check that it queues exactly that graph, so the page and the batch cannot drift apart. A small extension opens it only on an empty or stock canvas.
8. **One door, with a fallback:** `scripts/imagegen/server.mjs` (`npm run imagegen:serve`, 127.0.0.1:8790) has the same shape as the site's `ImageAI.edit` (prompt, references, aspect). In `auto` mode it tries the GPU first. It moves to Gemini (`GEMINI_API_KEY`) when ComfyUI does not answer, runs out of memory, fails or takes over 5 minutes. A refusal is not passed on to Gemini, so credits are not spent to hear it twice. Every answer lists the backends it skipped and why, so a fallback is never silent.
9. **No link to the admin, on purpose.** The laptop belongs to a developer, not to the atelier, so nothing in the site or the admin can send it work: there is no worker, no open port, and no queue it reads. The service listens on this computer only. The laptop's owner runs it by hand to make catalogue pictures, and the pictures enter the catalogue through the normal photo pipeline (picture checks, hashed uploads, ADR 0013). The admin's own studio keeps its cloud providers (docs/ai.md). If the atelier wants pictures made on its own machine one day, that is a new decision, with its own ADR.
10. **Gemini only on the laptop owner's say-so.** The fallback runs only when a `GEMINI_API_KEY` is set in this laptop's own `.env.local`, which is off by default. With no key, or with `IMAGEGEN_BACKEND=local`, every picture is made on the GPU or not at all.

## Measured on the laptop

All on AC power (on battery the GPU is held to a third of its clock, and every number doubles).

**Benchmark** (`npm run imagegen:bench`, 3 runs of 4 jobs, about 1 MP, 16:9, peak VRAM 11.0–11.6 GB of 12):

| Job | FLUX 3 Klein int8 | Qwen-Image-Edit-2511 FP8, 4 steps |
|---|---|---|
| Edit a room ("remove the mirror") | 24–25 s | 13–14 s warm, 21 s cold |
| Add a product from its photo, nothing locked | 34–35 s | 21–25 s |
| Place a painting, product kept exact | 33–35 s, drift 0.02–0.06 | 31–34 s, drift 0.03–0.08 |
| Loading the models (first picture after a start) | about 3 s more | about 7 s more |

**First shoot** (5 catalogue products at their catalogue size, a bathroom and a living room, 4:5, 2 variants, 14 pictures per model, `C:\ai\shoots\first\review.html` on the laptop):

| | FLUX 3 Klein | Qwen-Image-Edit-2511 |
|---|---|---|
| Pictures in `ready/` (drift under 0.12) | 13 of 14 | 10 of 14 |
| Average time per picture | 34.1 s | 27.6 s |
| Room framing | always kept | zoomed in on 3 of 14 (all caught by drift) |
| Colours | true to the room | the whole room warmer, sometimes orange |
| LED mirror glow | softer | stronger |

What the shoot taught, now in the code: (1) Qwen's encoder sees a reference at one megapixel rounded to 8 (912 × 1136 becomes 920 × 1144); unless the output canvas is that same size, the product put back shows a ghost of itself. Both models now draw on the reference's own canvas (drift on a painting: 0.22 → 0.10 for Qwen, 0.02 for FLUX). (2) Locking only the frame of a thin-framed mirror makes both models draw a second frame inside it: it is locked whole. (3) The background remover cut out what two mirrors reflected rather than the mirrors: those are cut by shape.

## Consequences

- Pictures made on the laptop cost nothing per shot. Nothing reaches a cloud provider unless the laptop's owner sets a key.
- About 18 GB of models for FLUX and the cutouts (48 GB with Qwen as well) and 6 GB of ComfyUI live in `C:\ai`. Neither is in the repo, and both are rebuilt by one command. The downloaded archives in `C:\ai\dl` (about 50 GB) can be deleted once `doctor` says ready.
- A Hugging Face token (read only) is needed again only to download FLUX again: `C:\ai\hf_token.txt` or `HF_TOKEN`.
- A ComfyUI update can rename nodes. `npm run imagegen -- doctor` checks every node and model file our graphs use against the running ComfyUI, and `imagegen.test.ts` pins the graph's shape.
- Changing model is a new graph in `graphs.mjs` plus a set in `models.json`. Callers do not change.
