# Render batches: how pictures from a pipeline reach a product

ADR 0013 sets the rules, ADR 0015 the delivery. This page is the round trip: which pictures are missing (the worklist), how they are made (Blender, a studio, an AI tool), the format they come back in (the batch), and where they go (the live catalogue after approval, or the test catalogue as labelled fixtures). Nothing reaches the live shop by itself: a person approves each picture in Admin › Produits › Studio photo.

## The round trip, in four commands

```sh
npm run catalogue:worklist -- --test miroir-rond-led --out wl.json     # 1. what is missing (--test: the test catalogue; without it, the live one)
blender -b --factory-startup -P scripts/renders/render.py -- wl.json renders/lune   # 2. render it, writes renders/lune/batch.json
npm run catalogue:fixtures -- renders/lune                              # 3a. test catalogue: labelled fixtures in the repo
node scripts/catalogue/import-batch.mjs renders/lune --upload           # 3b. live catalogue: uploaded and proposed for approval
```

1. **Worklist.** For each product, each required shot (`lib/ai/shotPlan.ts` `REQUIRED`) and each configuration that no picture covers yet (`lib/shop/coverage.ts`). Only what shows in a picture counts: size, finish, and every option group unless it is marked invisible (an anti-fog film; in the admin, "invisible" as 5th part of the group's `#` line). Configurations the rules forbid (ADR 0014) are not asked for. Each item is a batch item without `file` and `sha256`; a mirror's item also carries `model`, the mirror exactly as the 3D studio draws it.
2. **Render.** `scripts/renders/render.py` (Blender 4.2 or later, Cycles) builds each mirror from its `model`: frame, glass, back light at the chosen colour temperature. Studio shots (`packshot`, `angle`, `macro`) are made once per look when every size has the same shape ratio, since a packshot cannot tell 60 cm from 80 cm; room shots are made per size, in the bathroom set `public/rooms/bath.glb`. Options: `--samples 96` (quality), `--preview` (quarter size, 16 samples, no batch.json: to look before a long render), `--slug s`, `--shots packshot,room`. A picture already rendered with the same inputs and the same script is skipped.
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
| `source` | `render` when left out; `ai`, `photo` or `standin` otherwise. `render` and `ai` pictures are labelled as illustrations on the site. |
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

## When a picture is missing

- The gallery shows only pictures that do not contradict the choice. With no exact one, it shows the closest ones and says "Pas encore de visuel de ce choix exact." / "No picture of this exact choice yet.", with a link to see the exact choice in 3D.
- A product with no picture at all shows the placeholder (`public/catalog/placeholder.svg`, "Photo à venir" / "Photo coming soon").
- `node scripts/catalogue/check-images.mjs` lists, per product, how many pictures are still missing.
