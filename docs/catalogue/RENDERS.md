# Render batches: how pictures from a pipeline reach a product

ADR 0013 sets the rules, ADR 0015 the delivery. This page is the round trip: which pictures are missing (the worklist), how they are made (Blender, a studio, an AI tool), the format they come back in (the batch), and where they go (the live catalogue after approval, or the test catalogue as labelled fixtures). Nothing reaches the live shop by itself: a person approves each picture in Admin › Produits › Studio photo.

## The round trip, in four commands

Once per machine, fetch what the renderer photographs with (about 60 MB, kept outside the repo in `~/Library/Caches/interya-renders`, each file checked against Poly Haven's MD5): `node scripts/renders/hdri.mjs`.

```sh
npm run catalogue:worklist -- --test miroir-rond-led --out wl.json     # 1. what is missing (--test: the test catalogue; without it, the live one)
blender -b --factory-startup -P scripts/renders/render.py -- wl.json renders/lune   # 2. render it, writes renders/lune/batch.json
npm run catalogue:fixtures -- renders/lune                              # 3a. test catalogue: labelled fixtures in the repo
node scripts/catalogue/import-batch.mjs renders/lune --upload           # 3b. live catalogue: uploaded and proposed for approval
```

1. **Worklist.** For each product, each required shot (`lib/ai/shotPlan.ts` `REQUIRED`) and each configuration that no picture covers yet (`lib/shop/coverage.ts`). Only what shows in a picture counts: size, finish, and every option group unless it is marked invisible (an anti-fog film; in the admin, "invisible" as 5th part of the group's `#` line). Configurations the rules forbid (ADR 0014) are not asked for. Each item is a batch item without `file` and `sha256`; a mirror's item also carries `model`, the mirror exactly as the 3D studio draws it.
2. **Render.** `scripts/renders/render.py` (Blender 5.3 or later, Cycles) builds each mirror from its `model`, as the atelier makes it: 5 mm float glass with a polished arris and the green of its edge, silvered on the back, on a 3.5 cm stand-off, the frame behind, the LED strip between mirror and wall at the chosen colour temperature. Studio shots (`packshot`, `angle`, `macro`) are made once per look when every size has the same shape ratio, since a packshot cannot tell 60 cm from 80 cm; room shots are made per size, in the bathroom set `public/rooms/bath.glb` (not in git: get it once with `node scripts/rooms/download.mjs bath.glb`). Options: `--samples 256` (quality), `--preview` (half size, 64 samples, no batch.json: to look before a long render), `--slug s`, `--shots packshot,room`. A picture already rendered with the same inputs and the same script is skipped. To render pictures a product already has again (a new pipeline version), add `--redo` to the worklist command.

   **The pictures must pass for photographs.** That is their purpose: a client should not be able to tell them from the atelier's own product photography. What makes them so, and must not be taken out:
   - *A real room in the mirror.* A mirror shows what is in front of it. Each scene is lit by, and reflects, a photographed interior (an HDRI): a white loft with a window and plants for the studio shots, a sunlit room for the room shot. For angle and macro the interior turns with the camera, so every studio shot shows the same window. A flat colour or a plain wall in front makes the mirror a grey disc: the script warns when an HDRI is missing, and such a render is not for the catalogue.
   - *Softboxes hidden from the glass.* The studio's lights light the piece but do not show in the mirror, neither as reflection nor through the glass (a mirror is silver behind glass, so the ray that meets a light leaves the glass as transmission).
   - *Photographed surfaces.* The room's wall, floor and counter are textures of real plaster, tile and marble (Poly Haven, CC0), painted over where a wall would be.
   - *Light as a photographer has it.* Sun through a window on the right, the sky in the window as soft side light, the HDRI as fill. The LED's halo is a physical light on the wall, with a little lens bloom only on what is far brighter than the wall.
   - *A camera's traces.* Depth of field at f/4 to f/5.6, a trace of lateral colour at the corners, fine sensor grain. A denoised render is too clean to be a photograph.

   Judge every batch at full size against a real product photograph before importing it. If anything reads as computer graphics, it is not done.
3. **a. Test catalogue.** `catalogue:fixtures` runs the batch checks against the test products, writes JPEGs named by their hash under `public/catalog/test-renders/<slug>/`, and regenerates `lib/shop/testRenders.ts`. Each alt text says "illustration" and "test render". Commit both. Running it again for a product replaces that product's pictures.
3. **b. Live catalogue.** Below: the checks, the upload, the approval.

Check what changed with `npm run catalogue:worklist -- --test <slug>`: the count should drop to 0 for the shots you rendered.

## The folder

One folder per batch, holding the pictures (PNG or JPEG) and one `batch.json`:

```json
{
  "pipeline": "blender-interya",
  "version": "1.4.0",
  "at": "2026-12-14T10:00:00Z",
  "items": [
    {
      "file": "atlas-room-oak.png",
      "slug": "tasseaux-chene",
      "shot": "room",
      "shows": { "finish": "oak", "size": "<a size id of the product>" },
      "source": "render",
      "w": 2400, "h": 1350,
      "sha256": "<64 hex characters, the hash of the file>",
      "inputs": "<optional: the pipeline's own cache key, not kept>"
    }
  ]
}
```

| Field | Rule |
|---|---|
| `pipeline`, `version`, `at` | Required text. Kept on each picture as `from` and `at`. |
| `file` | A file in the folder: letters, digits, `.`, `_`, `-`; `.png`, `.jpg` or `.jpeg`. |
| `slug` | A product in the database the keys point at, active or not. |
| `shot` | `packshot`, `angle`, `macro`, `room`, `profile` or `scale`. |
| `shows` | `{ group: value }` the product offers: `size` (its size ids), `finish` (its finish ids), or one of its option groups. Empty `{}` when the picture shows no particular choice. |
| `source` | `render` when left out; `ai`, `photo`, `standin` or `ambiance` otherwise. `ambiance`: the real piece imagined in a room from its own photo; 4:5 for every shot, at least 1000 px wide, always placed after the atelier's photos, captioned « Images d'ambiance ». `render` and `ai` pictures are labelled as illustrations on the site. |
| `w`, `h` | The file's real size. At least twice the shot's minimum width (`lib/ai/shotPlan.ts` `MIN`). 4:5 portrait, 16:9 for `room` and `scale`, within 1 %. |
| `sha256` | The SHA-256 of the file, lowercase hex. |
| `inputs` | Optional. The pipeline's own cache key; not kept. |

What a picture shows decides where it appears (ADR 0013): it is shown for a configuration only when every value in its `shows` is the one chosen, and the picture naming the most choices wins its shot. So a packshot with `{ "finish": "black", "led": "warm" }` serves every size of that look, and a room shot naming the size serves only that size.

One problem anywhere refuses the whole batch, and nothing is uploaded. Two items may not be the same shot of the same product showing the same choices.

## The commands

Run from the repo root on a machine whose `.env.local` holds `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the database you mean (demo or live: writing to live needs the owner's yes, AGENTS.md).

```sh
node scripts/catalogue/import-batch.mjs ./renders/2026-12-14            # checks only
node scripts/catalogue/import-batch.mjs ./renders/2026-12-14 --upload   # checks, uploads, proposes
node scripts/catalogue/check-images.mjs                                  # checks every product's pictures, read-only
```

`--upload` stores each picture's average colour (`bg`, painted behind it while it loads), puts each file in the `products` bucket as `<slug>/<shot>-<first 12 hex of sha256>.<ext>` (a file never overwrites another), then adds it to the product's `proposed` list with what it shows. The product row is written only if nobody changed it meanwhile; run again if it says so. Running twice is safe.

`check-images.mjs` runs the same rules the admin runs on save (`lib/shop/images.ts` `checkImages`) on every product, and asks Storage for each of our files: it must exist, and its size must match the `bytes` recorded. Exit 1 lists every problem.

## Approving

Admin › Produits › Studio photo lists each proposed picture under its product with what it shows. **Publier** moves it from `proposed` to the product's pictures, after the same checks; **Retirer** deletes the file and its entry. The shop never sees `proposed`.

## AI pictures

`scripts/photos/generate.mjs` (Gemini) makes the same kind of batch: `--batch` copies its product pictures into `<out>/batch/` with a `batch.json` (`source: "ai"`). Then `import-batch.mjs <out>/batch --upload` as above. It no longer uploads by itself (CON-162).

### By hand in the Gemini app (how Lune's test pictures were made, CON-142)

The Blender renders did not pass for photographs, so Lune's pictures were made in the free Gemini app (Nano Banana) and imported as `source: "ai"`. Any product can be done the same way:

1. **Make each shot in Gemini.** Start from a real reference photo of the piece, then build each next shot by attaching the previous picture ("same mirror, same wall, now ..."), so the scene stays the same across shots. One picture per look (e.g. warm and neutral LED); one room picture per size. Name files `<shot>[-<size>]-<finish>.jpeg`.
2. **Check the size by eye.** Gemini does not hit an exact size. Measure the piece against something of known size in the picture (a basin is about 48 cm). Throw away a picture that shows the wrong size: Lune's 100 cm room came out 80 cm and was not used.
3. **Upscale.** The free app gives 1K pictures (895×1120, 1344×756); the batch needs at least 2000 px wide. Real-ESRGAN (`realesrgan-ncnn-vulkan -n realesrgan-x4plus -m <its folder>/models`, free, open source) ×4, then blend 80 % upscaled with 20 % plain lanczos resize (keeps the wall grain) and crop to 2000×2500 (4:5) or 2000×1125 (16:9) with sharp.
4. **Batch and import.** A `batch.json` as above with `"source": "ai"`, then `npm run catalogue:fixtures -- <folder>` for the test catalogue, or `import-batch.mjs` for the live one. `fixtures.mjs` keeps each item's `source`, so the site labels the pictures as illustrations.

Lune still lacks its straight-on packshot and its 100 cm room pictures (Gemini kept giving an angle and an 80 cm mirror); the gallery shows the closest pictures meanwhile (CON-179).

## When a picture is missing

- The gallery shows only pictures that do not contradict the choice. With no exact one, it shows the closest ones and says "Pas encore de visuel de ce choix exact." / "No picture of this exact choice yet.", with a link to see the exact choice in 3D.
- A product with no picture at all shows the placeholder (`public/catalog/placeholder.svg`, "Photo à venir" / "Photo coming soon").
- `node scripts/catalogue/check-images.mjs` lists, per product, how many pictures are still missing.
