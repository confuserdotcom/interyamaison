# 0015. How product pictures reach the page: test renders, one colour, hashed names, a placeholder

- Status: Accepted (2026-12-14, built in CON-166, with CON-159 and CON-162)
- Date: 2026-12-14
- Decided by: Claude (Opus 5.5), under the owner's standing go-ahead of 2026-12-14. It changes no price, writes nothing to a remote database and adds no dependency.
- Linear: CON-166 (coverage, worklist, test renders). Carried with it: CON-159 (the gallery follows the configuration), CON-162 (the AI photo script proposes through a batch), CON-142 (the first render pipeline).

## Context

- ADR 0013 ties each picture to the choices it shows, and says a picture that does not match is never shown. Stage 2 (docs/catalogue/ARCHITECTURE.md §2 and §3) proposed how to list the pictures that are missing and how to deliver the ones that exist.
- The atelier has no photographs of its catalogue yet. The client demo runs on the test catalogue in the code (`lib/shop/catalog.ts`, used when no database is connected), and its pictures are stock stand-ins that show no particular finish or size.
- The 3D studio already draws every mirror from its specification (`lib/mirror.ts`), with no model file per product. The only GLB files are the room sets, under a size budget (`scripts/rooms/budget.mjs`).
- Files in Storage are named by their hash and cached for a year (ADR 0013). One script, `scripts/photos/generate.mjs`, still uploaded with `x-upsert` to a name without a hash, so a new picture could be served as the old one from a cache.

## Decision

> Point 1 no longer applies since CON-456 (2026-12-25): the test renders and `catalogue:fixtures` are gone, and the test catalogue shows the pictures of `lib/shop/fresh.ts`. The rest stands.

1. **Test renders are fixtures, kept apart and labelled.**
   - The Blender script `scripts/renders/render.py` makes a batch from the worklist, in the format of [RENDERS.md](../../catalogue/RENDERS.md), with no hand step.
   - `npm run catalogue:fixtures -- <batch>` runs the same checks as the live import, then writes the pictures to `public/catalog/test-renders/<slug>/<shot>-<hash12>.jpg` and records them in `lib/shop/testRenders.ts` (generated, never edited by hand).
   - A test product with entries there shows them instead of its stock stand-ins. The live catalogue never reads that file.
   - Every alt text says "illustration" (ADR 0013) and "test render" / "rendu de test", so nobody takes one for a photograph of the piece.
2. **No model file per product.** A mirror's worklist item carries the outline the studio draws (`model`: outline and outer outline in metres, frame, light), and the renderer builds the mirror from it. A GLB per product would be a second copy of the shape to keep in step. The room set (`public/rooms/bath.glb`) is reused as the render's room, inside its existing budget.
3. **One colour per picture, `bg`.** Every import (the test fixtures, `import-batch.mjs`) stores the picture's average colour as `#rrggbb`. Approval keeps it. The page paints it behind the picture while the file loads. A blurred inline image was refused: about 600 bytes per picture, multiplied by every picture of the catalogue page.
4. **Delivery stays `next/image`.** One master file per picture; the optimiser makes the sizes, listed once in `lib/imageSrc.ts` `DEVICE_SIZES` and read by `next.config.ts`. When a choice is hovered or focused, the gallery fetches the matching picture early, at the exact URL `next/image` will ask for (`optimizedUrl`). No sizes are made at import.
5. **Versioning by name.** Each file is named by the hash of its bytes, everywhere: Storage (`<slug>/<shot>-<hash12>.<ext>`) and the test renders. A changed picture gets a new name, so a year of caching is safe. The AI photo script no longer uploads: `--batch` writes a batch, and its pictures take the same road as any render (check, hashed name, proposal, approval).
6. **A missing picture never breaks the page.**
   - A product with no picture at all gets the placeholder (`lib/shop/images.ts` `PLACEHOLDER`, `public/catalog/placeholder.svg`), 4:5, "Photo à venir" / "Photo coming soon".
   - A configuration with no exact picture shows the closest pictures that do not contradict it, and a line says so, with a link to see the exact choice in 3D.
   - The cart line shows the picture of the chosen configuration, or the product's first picture.

## Consequences

- To show a new render on the demo: run the worklist, render, run `catalogue:fixtures`, commit the pictures and `testRenders.ts`. Steps in RENDERS.md.
- Test renders add weight to the repo: about 500 KB for the twelve Lune pictures (2000 px masters, JPEG). A product's folder is cleared before its new batch is written, so old files do not pile up.
- The swap from test to real data needs no code change. The live catalogue comes from the database, and its pictures arrive through `import-batch.mjs` and the admin's approval, which already carry `bg`.
- Renders are illustrations. They help a client picture the piece; they do not replace photographs of what the atelier made. The page says so.

## Rejected

- **A GLB per product.** It duplicates `lib/mirror.ts` and has its own budget, for no gain while mirrors are drawn from their specification.
- **Sizes made at import, or Supabase image transforms.** These are a second set of files to keep in step, or a paid plan, for what `next/image` already does.
- **Test renders written into the demo database.** The demo would then depend on a remote write (an owner's yes each time) and on a database being up. The test catalogue must work with no database.
