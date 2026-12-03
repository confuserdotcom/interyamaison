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
| 6. Publish (once the sets live in storage) | `node scripts/rooms/publish.mjs …` | Uploads to the `room-sets` bucket under hashed names and updates `lib/roomFiles.json`. See below. |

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

`lib/roomFiles.json` (the manifest) says where the studio downloads each file from. ADR `../architecture/decisions/0003-room-assets-out-of-git.md` explains why.

- **`"base": "/rooms/"`** — the site serves them from `public/rooms/`, which is committed to git. `pack.mjs` keeps the manifest up to date. Commit the packed files and `lib/roomFiles.json` together.
- **`"base": "https://…/storage/v1/object/public/room-sets/"`** — they are in Supabase Storage, each under a name with its content hash. After packing, publish:

  ```bash
  # try it on the local database first (npm run db:start); do not commit the manifest this writes
  node scripts/rooms/publish.mjs --local

  # the real project: the owner runs this. Keys come from the shell, never from a file in the repo.
  # read -s keeps the key off the screen and out of the shell history.
  read -s "KEY?Paste the secret key, then Enter: "; echo
  ROOMS_SUPABASE_URL=https://bsbenywrlxxrfmuewcfw.supabase.co SUPABASE_SERVICE_ROLE_KEY=$KEY \
    node scripts/rooms/publish.mjs --yes
  unset KEY
  ```

  The key: Supabase dashboard, the project, Project Settings, API Keys. Use the **secret** key
  (it starts `sb_secret_`). The older "service_role" key under Legacy API keys works too.
  Never paste it into a chat, a file or a commit.

  Then commit `lib/roomFiles.json`. A file already uploaded is skipped; sets you did not re-pack stay as they were.

- **Working offline** with sets in storage: pack the rooms you need, then build with `NEXT_PUBLIC_ROOMS_BASE=/rooms/`.

`npm run check` fails if a file the manifest serves from the site is missing from `public/rooms/` or differs from it: run `node scripts/rooms/manifest.mjs` after packing by hand.

### Moving the sets to storage (one time, owner)

1. Apply `supabase/migrations/20261215000001_room_sets_bucket.sql` to the project (see `db.md`).
2. Run the publish command above with `--yes`, and commit `lib/roomFiles.json` on a branch.
3. Check the preview: `npm run e2e:studio` against it says each set is downloaded from storage.
4. A follow-up change removes `public/rooms/*.glb` and `*.hdr` from the working tree and adds them to `.gitignore`. Git history is not rewritten.
