Catalogue pictures made on this laptop's GPU, for free. The laptop is a developer's own, not the atelier's: nothing in the site or the admin can send it work, and pictures are made only when its owner runs these commands (ADR 0033). The code is in `scripts/imagegen/`.

```
 CLI / bench / batch (run by this laptop's owner)
                 │  HTTP, this computer only
                 ▼
     imagegen service :8790  ── local ──►  ComfyUI :8188  ─► RTX 4000 Ada
     (scripts/imagegen)       └─ only if this laptop's .env.local has GEMINI_API_KEY ─►  Gemini
```

## Install (once, about 40 GB of downloads)

```sh
npm run imagegen:install
```

This puts ComfyUI portable and the Qwen-Image-Edit-2511 model files in `C:\ai` (a plain ASCII path: ComfyUI's Python breaks on the `Î` in the user folder). It checks every file against the SHA-256 that Hugging Face publishes. Run it again at any time: finished files are kept and broken downloads resume. Files already downloaded elsewhere can be taken over with `-- --from C:\ai\dl`.

Optional, the second model (FLUX 3 Image Klein):
1. On huggingface.co, sign in with the atelier's account and open `black-forest-labs/flux-3-image-klein-comfy`. Read the FLUX Kommunity License, then "Agree". Commercial use of outputs is allowed while yearly revenue is under US$5M, as long as pictures are reviewed and marked as AI-made.
2. Settings › Access Tokens › create a "Read" token.
3. Save the token in Notepad as `C:\ai\hf_token.txt` (or set `HF_TOKEN`), then `npm run imagegen:install -- --set flux3-klein`.

## Run

Two windows:

```sh
C:\ai\start-comfy.bat          # the GPU side; first picture loads the model (slow), then it stays warm
npm run imagegen:serve         # the service on http://127.0.0.1:8790
```

Check: `npm run imagegen -- health` (who can answer), `npm run imagegen -- doctor` (ComfyUI has every node and file our graphs need).

## Use

Edit from reference pictures (the first is the base picture):

```sh
npm run imagegen -- edit --ref room.jpg --ref painting.jpg --prompt "Hang the painting from the second picture above the sofa" --aspect 4:5 --out out.png
```

Product kept exact: the product's own pixels are put back, and the model adds only light and shadow.

```sh
npm run imagegen -- place --room room.jpg --product mirror.png --box 0.35,0.18,0.3 --what "round brass mirror" --out out.png
```

- `--product` must be a PNG with a transparent background. For a mirror, leave the glass transparent too: the frame stays exact and the model paints the room's reflection.
- `--box x,y,w` is the top-left corner and the width, as fractions of the room picture (0.35 = 35 % from the left).
- `drift` (0 to 1) says how much the model had changed the product before it was put back. Above 0.12 the picture is flagged: the model moved things, so look at `out-raw.png` before using it.

Over HTTP, from scripts on this computer: `POST /v1/edit` and `POST /v1/place` with base64 pictures. The shapes are at the top of `scripts/imagegen/server.mjs`.

## Settings (environment, or `.env.local`)

| Variable | Default | Meaning |
|---|---|---|
| `IMAGEGEN_BACKEND` | `auto` | `auto` = GPU then Gemini; `local` = GPU only; `gemini` = cloud only |
| `GEMINI_API_KEY` | – | turns the cloud fallback on. Off by default: leave it unset to make every picture on this GPU |
| `GEMINI_IMAGE_MODEL` | `gemini-nano-banana-2.1` | the cloud model |
| `IMAGEGEN_LOCAL_MODEL` | `qwen-edit-2511` | the local graph (`scripts/imagegen/graphs.mjs`) |
| `IMAGEGEN_LOCAL_TIMEOUT_MS` | `300000` | give up on the GPU after this, then fall back |
| `COMFY_URL` | `http://127.0.0.1:8188` | where ComfyUI listens |
| `IMAGEGEN_HOST`, `IMAGEGEN_PORT` | `127.0.0.1`, `8790` | where the service listens; any address other than this computer requires `IMAGEGEN_TOKEN` |

## Measure

```sh
npm run imagegen:bench                    # every backend that is up, 2 runs of 4 jobs
npm run imagegen:bench -- --backend local --runs 3
```

Pictures, `results.json` and `summary.md` go to `C:\ai\bench\<date>`. Compare models on the same bench before changing the default.

## When something goes wrong

| What you see | Why | What to do |
|---|---|---|
| `skipped local: ComfyUI not reachable` | `start-comfy.bat` is not running | Start it. Meanwhile Gemini answers, if a key is set |
| `CUDA out of memory` then Gemini answers | another program holds the GPU (a game, Blender, a 3D studio tab) | Close it. Or lower the load: `start-comfy.bat --lowvram` |
| `doctor` says `MISSING node …` after a ComfyUI update | a node was renamed | Fix `graphs.mjs`, run `npx vitest run scripts/imagegen` |
| `doctor` says `MISSING file …` | install not finished, or a file was moved | `npm run imagegen:install` |
| the first picture takes a minute or more | the model is read from disk into RAM | Normal, once per ComfyUI start |
| `drift` high on every `place` | the box is too small or the prompt asks for changes | Make the product larger in the box; keep `--prompt` to light and mood |
