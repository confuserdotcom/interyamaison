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
     - A small manifest in git (`public/rooms/manifest.json`: room, file, hash, size) tells the studio where each file is.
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

Option 1, if the owner agrees.

Rewriting git history to remove the old files is **not** part of this decision. It needs its own yes, because every clone would have to be replaced.

## Consequences

- `pack.mjs` gains an upload step, using the service key from the shell and never from a committed file. The manifest is written alongside.
- The studio loads sets from the manifest's addresses. There is a local fallback for development without network.
- `budget.mjs` checks sizes from the manifest.
- A Storage bucket for room sets is public read and staff write, with its policies tested.
- Until this is done, sets keep being committed as before.
- To undo: copy the files back to `public/rooms/` and point the manifest at them.
