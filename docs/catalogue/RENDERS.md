# Render batches: how pictures from a pipeline reach a product

ADR 0013 sets the rules. This page is the format a render pipeline (Blender, a studio, an AI tool) delivers, and the two commands that use it. Nothing here goes live by itself: a person approves each picture in Admin › Produits › Studio photo.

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

One problem anywhere refuses the whole batch, and nothing is uploaded. Two items may not be the same shot of the same product showing the same choices.

## The commands

Run from the repo root on a machine whose `.env.local` holds `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the database you mean (demo or live: writing to live needs the owner's yes, AGENTS.md).

```sh
node scripts/catalogue/import-batch.mjs ./renders/2026-12-14            # checks only
node scripts/catalogue/import-batch.mjs ./renders/2026-12-14 --upload   # checks, uploads, proposes
node scripts/catalogue/check-images.mjs                                  # checks every product's pictures, read-only
```

`--upload` puts each file in the `products` bucket as `<slug>/<shot>-<first 12 hex of sha256>.<ext>` (a file never overwrites another), then adds it to the product's `proposed` list with what it shows. The product row is written only if nobody changed it meanwhile; run again if it says so. Running twice is safe.

`check-images.mjs` runs the same rules the admin runs on save (`lib/shop/images.ts` `checkImages`) on every product, and asks Storage for each of our files: it must exist, and its size must match the `bytes` recorded. Exit 1 lists every problem.

## Approving

Admin › Produits › Studio photo lists each proposed picture under its product with what it shows. **Publier** moves it from `proposed` to the product's pictures, after the same checks; **Retirer** deletes the file and its entry. The shop never sees `proposed`.
