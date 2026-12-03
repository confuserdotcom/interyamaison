# 3D room sets: build, pack, check

A room set is the furniture of one room in one style, as one 3D file. The studio loads it behind the client's piece. This guide rebuilds one from its sources.

All scripts are in `scripts/rooms/`. Each one explains itself in a comment at its top.

## The pipeline

```
sources.json ─fetch.mjs─▶ .cache/ ─build.py (Blender)─▶ out/<room>.glb ─pack.mjs─▶ public/rooms/ ─budget.mjs─▶ pass / fail
   slots/ + kits.json ─gen.mjs─▶ layouts/<room>-<style>.json ──┘
```

| Step | Command | What it does |
|---|---|---|
| 1. Layouts | `node scripts/rooms/gen.mjs [room…]` | Writes `layouts/<room>-<style>.json`: where each thing goes (from `slots/`) and what it is in each style (from `kits.json`). |
| 2. Sources | `node scripts/rooms/fetch.mjs [id…]` | Downloads every model and surface scan in `sources.json` into `scripts/rooms/.cache/` (not in git). Skips what is already there. |
| 3. Build and bake | `blender -b --factory-startup -P scripts/rooms/build.py -- <room>` | Places the furniture, bakes shadows and ambient light in Blender, renders the light probe, writes `scripts/rooms/out/<room>.glb`. Add `--preview` for a quick low-quality pass. |
| 4. Pack | `node scripts/rooms/pack.mjs [room…]` | Compresses for the web into `public/rooms/`: `<room>.glb` (full), `<room>-lite.glb` (weak phones) and `<room>-probe.hdr`. |
| 5. Budget | `node scripts/rooms/budget.mjs` | Fails if a set is too heavy. Also runs inside `npm run check`. |

## The budget

| File set | Limit |
|---|---|
| Full set plus its probe | 5 MB |
| Lite set | 1.5 MB |

If a set goes over:
- Lower `maxTris` for the heaviest piece in `pack.mjs` (scanned plants and vases are the usual cause).
- Drop or swap a piece in the style's kit (`kits.json`), then run steps 1, 3, 4 again.
- Never raise the limit without an ADR: it is what keeps the studio usable on a phone.

## Check it in the studio

```bash
npx next build && npx next start -p 3112
npm run e2e:studio
```

Then open http://localhost:3112/fr/pieces/<room> on a phone-sized window and a desktop one, and switch through the styles and décor levels.

## Where the files live

Today the packed files in `public/rooms/` are committed to git: on `main`, 10 GLBs and 5 probes (about 21 MB, five rooms); on `feat/visualizer-salon` (PR #103), 50 GLBs (about 110 MB) once every style is added. Git keeps every old version, so the repo grows with each re-bake. ADR `../architecture/decisions/0003-room-assets-out-of-git.md` proposes moving them to storage. Until the owner decides, keep committing them as before, and only commit a set when it has really changed.
