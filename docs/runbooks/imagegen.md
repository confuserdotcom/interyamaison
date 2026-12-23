# Local image studio (a developer's laptop)

Catalogue pictures made on this laptop's GPU, for free. The laptop is a developer's own, not the atelier's: nothing in the site or the admin can send it work, and pictures are made only when its owner runs these commands (ADR 0034). The code is in `scripts/imagegen/`.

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

This puts ComfyUI portable, the FLUX 3 Image Klein model files (the default, see below for its token), the BiRefNet cutout model (MIT) and the Real-ESRGAN x4plus upscaler (BSD-3, 64 MB, for catalogue sizes) in `C:\ai` (a plain ASCII path: ComfyUI's Python breaks on the `Î` in the user folder). It checks every file against the SHA-256 that Hugging Face publishes. Run it again at any time: finished files are kept and broken downloads resume. Files already downloaded elsewhere can be taken over with `-- --from C:\ai\dl`.

FLUX 3 Image Klein is gated, so install it once with a token. It is the default because it made 13 of 14 catalogue pictures usable on our first shoot, against 10 of 14 for Qwen (ADR 0034):
1. On huggingface.co, sign in with your own account and open `black-forest-labs/flux-3-image-klein-comfy`. Read the FLUX Kommunity License, then "Agree". Commercial use of outputs is allowed while yearly revenue is under US$5M, as long as pictures are reviewed and marked as AI-made.
2. Settings › Access Tokens › create a "Read" token.
3. Save the token in Notepad as `C:\ai\hf_token.txt` (or set `HF_TOKEN`), then `npm run imagegen:install`.

The other model, Qwen-Image-Edit-2511 (Apache-2.0, no token, a little faster, warmer colours, reframes more often): `npm run imagegen:install -- --set qwen-edit-2511`, then `IMAGEGEN_LOCAL_MODEL=qwen-edit-2511` for a run.

## Run

Two windows:

```sh
C:\ai\start-comfy.bat          # the GPU side, and its page in your browser; the first picture loads the model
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

Cut a product out of its photo (transparent background, the camera's own pixels kept):

```sh
npm run imagegen -- cutout --in photo.jpg --out product.png
```

Always look at the edges before using a cutout. Measured on our own photos, the background remover (BiRefNet) is right for paintings and for an organic mirror filled to its outline, but **wrong for most mirrors**: it reads the glass as a window and cuts out what the mirror reflects (a plant, a shelf). For a product with a simple shape, crop the photo tightly to it and cut by shape instead. That is exact, and needs no GPU:

```sh
npm run imagegen -- cutout --in lune-tight.jpg --shape ellipse --out lune.png     # round and oval mirrors
npm run imagegen -- cutout --in capsule-tight.jpg --shape capsule --out capsule.png
npm run imagegen -- cutout --in medina-tight.jpg --shape rect --out medina.png     # a canvas photographed edge to edge
npm run imagegen -- cutout --in sable.jpg --fill hull --out sable.png              # organic mirror: remover, filled to its outline
npm run imagegen -- cutout --in photo.jpg --mask mask.png --out product.png       # anything else: a hand-made mask, white = product
```

## In ComfyUI's page: see it and control it

`C:\ai\start-comfy.bat` opens ComfyUI in your browser on the workflow **Interya - Place a product**: boxes and wires you can see and change.

1. **Room photo** and **Product** (a PNG cutout, or a photo cropped tightly to it): *choose file to upload*.
2. **Where and how big**: the product's width, left edge and top edge, in pixels of the 912 × 1136 result. The width is the product's own: the empty border a cutout keeps is trimmed first, as the batch does (the node *Trim to the product*, from the Interya extension).
3. **Run**. About 35 s. **Run** again for another version (the seed changes each time).

Left to right, one colour each: **1 · Your pictures** (blue), **2 · Where and how big** (yellow), **Automatic** (three folded boxes: cut out and place, FLUX, put the product's own pixels back; double-click one to see inside) and **3 · Result** (green): the picture, saved in `C:\ai\ComfyUI_windows_portable\ComfyUI\output\interya`, with what the model was given and what it drew below it. Each part has a note. Same model, settings and instruction as the batch: on 21 December 2026 the same shot made from the page and from the batch differed inside the product by 1.9 of 255 (resizing), and the page took about 29 s. The *Version (seed)* field on the FLUX box is what *Run* again changes.

It opens only on an empty canvas or ComfyUI's own example: a workflow you have open stays open. It is saved by `npm run imagegen:ui` (with ComfyUI running), which also checks that the saved workflow runs exactly what the code builds. Run it again after a ComfyUI update. To start ComfyUI without opening the browser (for the batch only): `C:\ai\start-comfy.bat --disable-auto-launch`.

## Catalogue pictures in one command

```sh
C:\ai\start-comfy.bat                                  # once, in its own window
npm run imagegen:batch -- C:\ai\shoots\december.json    # every shot in the list
npm run imagegen:batch -- C:\ai\shoots\december.json --only miroir-rond-led
```

The shoot list is a JSON file kept on this laptop, never in the repo. Paths are relative to it:

```json
{
  "out": "december",
  "aspect": "4:5",
  "variants": 2,
  "rooms": {
    "bain": { "photo": "rooms/bain.png", "widthCm": 250, "hang": [0.5, 0.3] },
    "salon": { "photo": "rooms/salon.jpg", "widthCm": 380, "hang": [0.45, 0.35] }
  },
  "shots": [
    { "product": "miroir-rond-led", "size": "60", "photo": "products/lune-tight.jpg", "rooms": ["bain"], "what": "round backlit LED mirror", "lock": "edge", "cut": "ellipse" },
    { "product": "tableau-medina", "size": "60x80", "photo": "products/medina-tight.jpg", "rooms": ["salon", "bain"], "what": "canvas painting, unframed", "cut": "rect" }
  ]
}
```

- **A room** is measured once on its photo. `widthCm` is how many centimetres of wall the photo's full width shows. Measure it on something of known size: a vanity is often 120 cm, a door leaf 80 cm. `hang` is where a piece's centre goes, as fractions of the photo (0.5, 0.3 = centred, a third from the top). Use rooms with a clear wall: real photos, the 3D room renders, or a room cleared first with `edit --prompt "Remove the mirror…"`.
- **A shot** names the product and its size exactly as `catalogue/sizes.csv` has them (`size code` column), so a 60 cm mirror is 60 cm in every room. The batch checks every product, size, photo and room before the GPU starts.
- `"lock": "edge"` keeps only the frame exact, for mirrors: the glass then reflects each room. The default, `"whole"`, keeps every pixel of the product. `"edge"` sets the frame's width as a share of the product's width (default 0.025, right for our LED mirrors' glass edge). Match the real frame: Sable's thin brass frame needs about 0.012. Too wide a band takes in a strip of glass, and the model draws a second frame inside the real one.
- `"cut"` says how the product is cut out: `"auto"` (the background remover), `"outline"` (the remover, filled to the product's outline: organic mirrors, whose glass the remover sees through), `"ellipse"`, `"capsule"`, `"rect"` for a photo cropped tightly to a product of that shape, `"frame"` for an organic mirror with a brass or gold frame on a plain wall (its outline is traced along the frame; no GPU), `"glow"` for a backlit mirror (traced where the dark glass meets the LED halo) or `"fill"` for a bare-edged mirror on a plain wall, wavy ones too (the wall is flooded in up to the edge). Crop `"glow"` and `"fill"` photos with some wall on every side. `"draft": true` shoots a piece not yet in `catalogue/sizes.csv`, its `"size"` then plain `"<w>x<h>"` in cm: for looking at only, never imported. Use a shape for every round, capsule or rectangular piece. The batch warns when a cutout covers under 10 % of its photo: look at it before trusting any picture made from it.
- **Mirrors, measured on our first shoot:** LED mirrors (Lune, Capsule) work with `"lock": "edge"`, and the glass then reflects each room. A thin-framed mirror (Sable) does not: the models draw a second frame inside the real one. Lock it whole (`"cut": "frame"`, `"lock": "whole"`), which keeps the real reflection from its photo. Until 21 December 2026 it was cut with `"outline"`, which joined the remover's gaps with straight lines: every Sable picture before then has its bottom-right corner cut off. Remake them.
- The batch is **local only**: it never calls a cloud provider, whatever `.env.local` says.

It writes `cutouts/` (check these first), `ready/` (drift under 0.12), `check/` (look before using) and `report.csv`. Nothing is uploaded. Kept pictures go through the catalogue's photo pipeline (`docs/catalogue/RENDERS.md`) with `source: "ai"`: the shop then labels them as illustrations in the gallery and as AI-generated in the footer, which FLUX's licence requires (reviewed, and marked as AI-made).

To judge a shoot, or two models on the same list, by eye: `npm run imagegen:review -- C:\ai\shoots\december flux qwen` opens a page with each shot side by side.

Over HTTP, from scripts on this computer: `POST /v1/edit` and `POST /v1/place` with base64 pictures. The shapes are at the top of `scripts/imagegen/server.mjs`.

## A wall seen at an angle

More than one view per room: FLUX makes new angles of an empty room from one photo (`edit --ref room.png --prompt "The same room photographed from its left corner, at about 45 degrees to the main wall… nothing hangs on the walls"`, about 23 s). A product pasted flat on such a wall looks like a sticker, so it is bent onto the wall instead, still its own pixels.

1. `npm run imagegen -- wall --room C:\ai\shoots\december\rooms\salon-45.png` opens a page beside the photo.
2. Click the wall's four corners: top-left and top-right on the ceiling line, then bottom-right and bottom-left on the floor line (they snap straight below). A corner outside the photo: click where it would be, in the striped margin. Then click where the piece's centre goes.
3. Type the left side's real height (floor to ceiling: about 260 cm) and the piece's size: the blue outline shows the piece at its real size. Too big or too small means the height is wrong.
4. **Copy**, and paste the line into the shoot list's `rooms` (give it a name: `"salon-45": {…}`). It replaces `widthCm`; `hang` is then a share of the wall.

In ComfyUI: the workflow **Interya - Place on an angled wall** (Workflows, on the left) takes the same line and the product's width in cm. Its node is checked against the batch each time `npm run imagegen:ui` runs.

Measured on 21 December 2026, two FLUX rooms at about 45°, four products, four versions each: 10 of 16 ready (peony 4, Sable 3, Medina 3). The fourth, the round LED mirror, landed in `check/` 4 times out of 4 yet looked right by eye: its locked frame is a thin ring, and bent, a small difference along it reads as drift. Look at those rather than throwing them away. The ComfyUI workflow and the batch give the same product, within 1 of 255.

The width is worked out from the height through the camera's field of view (65°: a phone's main camera and most renders). The limit: a flat photo has no side. Beyond about 35° a mirror's edge thickness is missing; those shots need a product photo taken at that angle.

## A whole catalogue: every mirror, every look

How the mirrors in `public/photos` were shot (CON-408). There is one photo per mirror, taken in a bathroom, and the shoot gives each one the shots `lib/ai/shotPlan.ts` asks for, at the sizes and in the looks the catalogue sells.

1. **Cut out each mirror from its photo**, cropped with some wall on every side. BiRefNet cannot see a mirror (it cut 2 to 5 % of Galet and Ambre), so the outline is traced:
   - `--shape glow` for a backlit mirror: the step from dark glass up into the LED halo.
   - `--shape fill` for a bare edge on a plain wall: the wall is flooded in up to the line. This works for wavy mirrors too; rays could not follow Vague's troughs.
   - `--shape frame` for brass.

   Look at every cutout on a coloured background before going on.
2. **The other finishes of a frame**: `npm run imagegen -- refinish --in sable-brass.png --colour "#2b2420" --out sable-black.png` repaints the frame's own pixels in the swatch from `catalogue/choices.csv`, keeping their light and shade. The frame is painted as one unbroken band: colour only measures its width, so the pale spots where brass reflects a white ceiling are painted too. Then use the file in a shoot list with `"cut": "none"`.
3. **Rooms**:
   - The studio wall and the 16:9 rooms are FLUX `edit`s of the rooms we have: the same room "photographed wider" or "at night".
   - An evening room makes an LED read as switched on. An edit at the same aspect keeps the geometry, so a wall measured on the day photo still holds.
   - A measure on a 16:9 room comes from something of known size in it: a basin is about 45 cm, a sofa 200 cm.
4. **One shoot list per look** (the batch names files by product, size and room):
   - packshot (the studio wall) and angle at 4:5;
   - one room per size at 16:9.

   Pieces not in the catalogue yet are `"draft": true`. Run them one after the other.

   Keep the whole mirror for every piece: `"lock": "whole"`. Its glass then keeps the reflection it had in its photo, as Sable's does. With `"edge"`, FLUX repainted the glass of every frameless LED mirror as the wall behind it: Lune, Capsule, Galet, Nuage and Ambre came out as empty glowing rings (22 December 2026). Hang a piece above a basin at least 30 cm over its rim, or it covers the taps.
5. **`npm run imagegen:deliver -- <out folder> --to <batch folder> --with-check`**:
   - Takes the best version of each shot, upscales it four times and crops it to the catalogue size (2000 × 2500, or 2400 × 1350 for 16:9).
   - Cuts the close-up (`macro`) from the upscaled packshot.
   - Writes `batch.json` (`docs/catalogue/RENDERS.md`).

   Then `node scripts/catalogue/import-batch.mjs <batch folder>` checks it against the products. `--upload` needs the database keys and the owner's yes, and CON-405 must be live first.

The scripts for the December shoot are kept on the laptop: `C:\ai\shoots\catalogue\make.mjs` writes the shoot lists and `run-all.sh` runs them.

## Settings (environment, or `.env.local`)

| Variable | Default | Meaning |
|---|---|---|
| `IMAGEGEN_BACKEND` | `auto` | `auto` = GPU then Gemini; `local` = GPU only; `gemini` = cloud only |
| `GEMINI_API_KEY` | – | turns the cloud fallback on. Off by default: leave it unset to make every picture on this GPU |
| `GEMINI_IMAGE_MODEL` | `gemini-nano-banana-2.1` | the cloud model |
| `IMAGEGEN_LOCAL_MODEL` | `flux3-klein` | the local graph (`scripts/imagegen/graphs.mjs`); `qwen-edit-2511` is the other |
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
| batch: `does not fit in a 4:5 picture of this room` | the piece is too big for the slice of the room a portrait keeps | Hang it lower (`hang`), use a room photo showing more wall, or `"aspect": "1:1"` |
| a cutout has a halo or a missing part | the background remover was unsure | Retake the photo on a plain contrasting background, or fix the PNG by hand: the batch reuses `cutouts/<product>.png` if it exists |
| a mirror's cutout is a plant, a shelf or a sliver | the remover cut out the reflection, not the mirror | Crop the photo tightly and use `"cut": "ellipse"` / `"capsule"` / `"rect"`, or `--mask` |
