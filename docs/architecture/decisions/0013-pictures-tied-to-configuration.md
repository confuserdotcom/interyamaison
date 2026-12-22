# 0013. Product pictures say which options they show

- Status: Proposed
- Date: 2026-12-14
- Decided by: Claude (Opus 5.5) under the owner's standing go-ahead of 2026-12-14 ("take the smartest decisions"). It has no effect on prices or remote data. Each step that does (a migration, an upload) still needs its own yes.
- Linear: CON-155. Carried out in CON-156, CON-157, CON-159. Rendering in CON-142.

## Context

- A product picture (`Img` in `lib/shop/catalog.ts`) can name one `finish`. `components/shop/Gallery.tsx` shows that finish's picture when the buy box picks the finish, or says the photo is still to come.
- Nothing else ties a picture to what it shows. A photo of the 60 × 90 brass Sable is offered for every size and every frame.
- Once the catalogue has separate option groups (frame, LED tone, anti-fog: CON-156), one key per picture is not enough. A picture for every combination is not possible either: Sable alone would need 3 sizes × 4 frames × 6 shots = 72 pictures, and most shots do not change with every option. A close-up of the frame does not change with size.
- Product data lives in the database (`products.data`, jsonb), edited in the admin. It is not in git. So a git manifest like the room sets' (`lib/roomFiles.json`, ADR 0003) cannot be the list of a product's pictures.
- Pictures come from four sources:
  - real photos (`public/photos/`);
  - licensed stand-ins (`public/catalog/`);
  - AI pictures (Gemini, `scripts/photos/generate.mjs`, approved in the admin through `withApproved`);
  - later, Blender renders (CON-142).
- `lib/ai/shotPlan.ts` already fixes the shot names (packshot, angle, profile, macro, room, scale), their aspect ratios (4:5, or 16:9 for room and scale) and their minimum widths (900 to 1000 px).

## Options

1. **A hash of the full configuration per picture.**
   - Good: simple to compare.
   - Bad:
     - The number of pictures explodes.
     - Changing any option, even one a shot does not show, makes every picture stale.
     - It cannot say "this close-up is right for every size".
2. **Each picture lists the options it shows (a partial configuration).**
   - Good:
     - One picture covers every configuration that agrees on what it shows, so the count stays small.
     - It grows out of today's `finish` field.
     - It is easy to check against the product's options.
   - Bad: someone must state truthfully which options are visible. A picture that leaves out a visible option would be shown wrongly.
3. **No stored pictures for options; show the live 3D model.**
   - Good: always exact for mirrors, because the studio draws every option.
   - Bad:
     - A 3D model is not a photo, so a visitor cannot judge the real material from it.
     - It is heavy on the product page.
     - It does not exist for neon, art or wallpaper products.

## Decision

Option 2, with the 3D studio as a link, not a stand-in.

### The picture record

`Img` gains these fields:
- `shows?: Record<string, string>`: option group to value, for example `{ size: "80x120", frame: "oak" }`. It must name **every group that changes how this picture looks**. A picture without `shows` claims that no option is visible in it. That is only true of pictures that show no option at all (a detail of the fixing, the workshop).
- `source: "photo" | "standin" | "ai" | "render"`. Today this is guessed from `shot`.
- `sha256` and `bytes` of the stored file, written at upload, so the check can tell when a file has changed.

`finish: "x"` is read as `shows: { finish: "x" }`. Old records keep working and are rewritten when next saved.

### Which picture the page shows

For the configuration the client has chosen:
1. A picture **matches** when every value in its `shows` equals the chosen value.
2. Among matching pictures of the same shot, the one naming the most groups wins. Ties go to the order the admin set.
3. A picture that does not match is **never** shown as this configuration.
4. When the main shot (packshot) has no match, the gallery opens on the first matching picture of any shot.
   - It says plainly, in fr and en, that a photo of this exact choice is still to come, as it does today for a finish.
   - It offers "Voir en 3D / See it in 3D" through the existing `studioQuery` link.
5. `source` "ai" and "render" pictures are labelled as illustrations, as AI pictures are today.
   - Later (CON-405, CON-416): an AI picture also names AI, in the gallery caption ("Images générées par IA" / "AI-generated images") and in its own alt text ("illustration générée par IA" / "AI-generated illustration"), so a screen reader hears it on the picture too. A render says "illustration" only.

### Where files are stored

- Uploaded pictures go to the public `products` bucket at `<slug>/<shot>-<hash12>.<ext>`, where the hash is the first 12 hex characters of the file's sha256.
- A new file gets a new name, so it can be cached for ever and an old order's picture is never overwritten. This is the room sets' rule (ADR 0003), applied to the existing bucket. No new bucket or policy is needed.
- `isOwnPhotoUrl` already accepts names of this form.

### Checks

- A pure function `checkImages(product)` refuses:
  - a `shows` group or value the product does not offer;
  - a duplicate (same shot, same `shows`);
  - a `source` other than `photo` with no illustration label.
- The admin's product form runs it on save. A unit test runs it on `SEED_PRODUCTS`, so CI covers the products in git.
- When an option value is removed from a product, the admin lists the pictures that name it and asks for them to be removed or re-tagged, instead of leaving them unreachable.
- A script, `scripts/catalogue/check-images.mjs`, runs the same check against the live table plus a HEAD request on each file (size against `bytes`). It needs a read key, so it is run by hand, not in CI. This is the same split as `check-manifest.mjs` (CON-56).

### What a render pipeline hands over

A render batch (Blender or other) delivers a folder holding the pictures and one `batch.json`:

```json
{
  "pipeline": "blender-cycles", "version": "git sha of the pipeline", "at": "2026-12-20T10:00:00Z",
  "items": [
    { "file": "sable-packshot-oak-80x120.png", "slug": "miroir-organique-laiton", "shot": "packshot",
      "shows": { "frame": "oak", "size": "80x120" }, "w": 2000, "h": 2500, "sha256": "…",
      "inputs": "sha256 of the scene, materials and spec used, for the pipeline's own cache" }
  ]
}
```

- Every `shows` must use the product's real option ids and values (CON-154). A batch naming an unknown value is refused as a whole.
- Sizes: at least 2× the shot's `minWidth` in `lib/ai/shotPlan.ts`, in its aspect ratio (4:5, or 16:9 for room and scale), sRGB, PNG or JPEG quality 90 or more. The site makes the web sizes through `next/image`.
- An import script uploads each file under its hashed name and adds it to the product as **proposed**. A person approves each picture in the admin contact sheet, as with AI pictures. Nothing in a batch goes live by itself.
- `inputs` belongs to the pipeline. The site stores it and never reads it.

## Consequences

- Easier:
  - One rule covers photos, stand-ins, AI pictures and renders.
  - The number of pictures grows with what each shot shows, not with every combination.
  - Wrong-configuration pictures are ruled out by code, not by care.
  - A rendering pipeline gets a written contract to build to.
- Harder:
  - Whoever tags a picture must name every visible option. The admin helps by offering the product's groups as choices, not free text.
  - The product form's pipe-separated image line gets one more column. It should move to a proper picture list during the admin redesign (CON-43).
- To carry out:
  - CON-156: option groups. `shows` uses their ids.
  - CON-157: `checkImages`, the hashed upload, `check-images.mjs` and the batch import.
  - CON-159: the gallery rule and its fallback.
  - CON-142: the first render batch, to this contract.
- To undo: `shows` is optional and `finish` keeps its meaning, so dropping the new fields brings back today's behaviour. The stored files stay valid, because their names are only longer.
