# 0003. Room sets are stored outside git

- Status: Accepted (owner, 2026-12-03)
- Date: 2026-12-03
- Decided by: the owner (pending)
- Linear: project "Foundations"

## Context

- The packed room sets (`public/rooms/*.glb`, `*-probe.hdr`) are committed to git.
  - On `main`: 10 GLBs, about 21 MB.
  - On `feat/visualizer-salon` (PR #103), with every style: 50 GLBs, about 110 MB.
- Git keeps every old version. Each re-bake adds the full size again, so clones get slower and the repo keeps growing.
- The files can be rebuilt from the scripts in `scripts/rooms/` (see `../../runbooks/assets.md`), so git is not the only copy of the work.
- The size budget (`scripts/rooms/budget.mjs`) must keep working.

## Options

1. **Supabase Storage (or another CDN), file names with a content hash.**
   - How it works:
     - `pack.mjs` uploads the files.
     - A small manifest in git (`lib/roomFiles.json`: file, stored name, hash, size) tells the studio where each file is.
     - The budget reads the manifest.
   - Good:
     - The repo stays small.
     - Files are cached for ever, because a new bake gets a new name.
     - Old orders can keep pointing to old sets.
   - Bad:
     - One more step to publish a set.
     - The studio depends on the storage being up. Vercel already depends on Supabase.
2. **Git LFS.**
   - Good: almost no code change.
   - Bad:
     - GitHub's LFS storage and bandwidth limits.
     - Vercel has to fetch LFS files at build.
     - The files still deploy with every build.
3. **Keep them in git.**
   - Good: nothing to do.
   - Bad: the repo grows with every bake.

## Decision

Option 1. The owner gave the go-ahead on 2026-12-03 ("choose the best"). The steps that touch the remote project (the bucket migration, the upload) still need the owner's yes each time, as AGENTS.md says.

Rewriting git history to remove the old files is **not** part of this decision. It needs its own yes, because every clone would have to be replaced.

## Consequences

As built in CON-14:

- **The manifest is `lib/roomFiles.json`**, not a file in `public/rooms/`. It is imported by `lib/roomSet.ts`, so it is part of the build and can never be out of step with the code that reads it. It holds a `base` address and, for each file, its stored name, size and SHA-256.
  - `base: "/rooms/"`: the files are served by the site from `public/rooms/` (today).
  - `base: "<project>/storage/v1/object/public/room-sets/"`: the files are in storage, each under a name with its hash (`living.3f9a1c2b4d5e.glb`).
  - A file the manifest does not list gives no address, and the studio shows the room drawn in code.
- **Three scripts write or read it** (`scripts/rooms/`):
  - `manifest.mjs` writes it from `public/rooms/` with base `/rooms/`; `--check` compares.
  - `pack.mjs` updates it after packing while the base is `/rooms/`; otherwise it says to publish.
  - `publish.mjs` uploads to the `room-sets` bucket and rewrites it. It skips files already there, and keeps the entries of sets it did not upload, so publishing one room drops none.
- **The bucket `room-sets` is public read and service-key write only.** This differs from the "staff write" first proposed: no one uploads sets from the browser, so no signed-in role needs to, and a stolen staff session cannot swap a room. Tested in `tests/db/roomsets.test.ts`. It only accepts `model/gltf-binary` and `image/vnd.radiance`, up to 10 MB a file.
- **Offline work:** `NEXT_PUBLIC_ROOMS_BASE=/rooms/` serves the plain names from `public/rooms/` whatever the manifest says, after `pack.mjs`.
- **`budget.mjs` reads sizes from the manifest**, so it works with the files in storage. While the base is `/rooms/` it also fails when a file is missing from `public/rooms/` or differs from the manifest.
- **`e2e:studio` checks each room's set is downloaded from the manifest's base.**
- **`check-manifest.mjs` proves the manifest points where it says, in `npm run check` (CON-56).** With a storage base it HEADs every entry and compares the size in storage with the size the manifest claims; a file that was rebuilt and never published, or published as a different byte, fails the build with its name and the fix. With a local base it only checks every entry has a path, a sha256 and a size, because `budget.mjs` already compares the disk copy then. It does not repeat `budget.mjs`'s disk check: that one owns the files in `public/rooms/`.
- **Order of the move:**
  1. Code (this change): files still in git, manifest base `/rooms/`. Nothing changes for visitors.
  2. Owner: apply the bucket migration to the remote project, run `publish.mjs`, commit the new manifest.
  3. A follow-up removes `public/rooms/*.glb|hdr` from the working tree and ignores them. History is not rewritten. Done 2026-12-16 (CON-53): `scripts/rooms/download.mjs` puts the published files back on disk, checked against their SHA-256, for the renders and for offline work.
- To undo: take `public/rooms/*.glb|hdr` out of `.gitignore`, get the files (`download.mjs`), run `node scripts/rooms/manifest.mjs`, which points the manifest at the site again, and commit the files with it.
