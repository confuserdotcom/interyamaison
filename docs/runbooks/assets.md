# 3D room sets: build, pack, check

A room set is the furniture of one room in one style, as one 3D file. The studio loads it behind the client's piece. This guide rebuilds one from its sources.

All scripts are in `scripts/rooms/`. Each one explains itself in a comment at its top.

The packed sets are not in git (CON-53). The studio downloads them from the `room-sets` storage bucket, and `lib/roomFiles.json` says from where. On a fresh clone `public/rooms/` is empty, and the studio, `npm run check` and the browser tests all work without it.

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
| 4. Pack | `node scripts/rooms/pack.mjs [room…]` | Compresses for the web into `public/rooms/`: `<room>.glb` (full), `<room>-lite.glb` (what every phone opens on; weak phones keep it, CON-355) and `<room>-probe.hdr`. |
| 5. Budget | `node scripts/rooms/budget.mjs` | Fails if a set is too heavy. Also runs inside `npm run check`. |
| 6. Publish | `node scripts/rooms/publish.mjs …` | Uploads to the `room-sets` bucket under hashed names and updates `lib/roomFiles.json`. See below. Commit only `lib/roomFiles.json`: git ignores the packed files. |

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

`--preview` also writes `out/<room>-preview-home.jpg`, the set seen from the studio's first view (`HOME` in `lib/camera.ts`). Look at it before a full bake: it is what the client sees first.

## The lived-in level

Pieces whose id starts with `lived-` show only at the "lived in" décor level (`dc=lived`). The first view frames the mirror wall, so every room needs at least one lived-in cue there, not only in corners the camera never reaches (CON-48).

The cue is a cloth left on the furniture under the mirror: a throw, a towel or a jacket. Blender drapes it (`drape()` in `build.py`). In a layout:

```json
{ "id": "lived-throw", "cloth": { "size": [0.32, 0.8], "mat": "linen-rust", "frames": 80, "on": "console", "hang": 0.42 }, "at": [0.04, 0, 0], "rot": 3 }
```

- `on`: what it lies on. A piece id from the same layout, or a block `{ "at": centre, "size": [w, h, d] }` for a surface drawn in code (the bath slab, the salon counter in `components/studio/rooms.tsx`).
- `hang`: metres that hang over the front edge. Only `at[0]` (left/right) counts; height and depth come from the support.
- `pin` (optional): metres at the back held still while the rest falls. Without it a cloth hanging over an edge slides off whole: Blender's cloth friction does not hold it. Defaults to the part that stays on top.
- In generated layouts the same goes in `slots/<room>.json` with `"role": "cloth"`; `kits.json` gives each style's fabric (`cloth.mat`). A `"mat"` on the slot wins over the kit: use it where the style's fabric disappears against that room's furniture (the salon towels are stone for that reason).
- Pick a fabric that stands out from what it lies on. Rust on dark wood, or charcoal on dark wood, barely shows.
- Keep the id `lived-throw…`, `lived-towel…` or `lived-jacket…`: `pack.mjs` keeps those in the lite set for phones.

`node scripts/e2e/decor.mjs http://localhost:3123 1440 900 <shots-dir>` (and `390 844`) checks that each set looks different between "furnished" and "lived in" from the first view, and saves side-by-side pictures. It counts the share of the view whose colour changes visibly and needs at least 1% (the best set before CON-48 reached 0.8%). On phone the studio controls still cover the furniture under the mirror, so most sets stay under 1% at 390×844 until CON-63 is done.

## Where the files live

`lib/roomFiles.json` (the manifest) says where the studio downloads each file from. ADR `../architecture/decisions/0003-room-assets-out-of-git.md` explains why.

- **`"base": "https://…/storage/v1/object/public/room-sets/"`** (today) — they are in Supabase Storage, each under a name with its content hash. After packing, publish:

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

- **`"base": "/rooms/"`** (only to undo ADR 0003) — the site would serve them from `public/rooms/`. `node scripts/rooms/manifest.mjs` writes this base from the files there; they would then have to come back into git, so take them out of `.gitignore` first.

### Getting the files on disk

Some work needs the packed files in `public/rooms/`:

| What | Command |
|---|---|
| The product renders (`scripts/renders/render.py` loads `bath.glb`) | `node scripts/rooms/download.mjs bath.glb` |
| Working offline, or testing a set before it is published | `node scripts/rooms/download.mjs` (every file), or `pack.mjs` for the sets you rebuilt; a local build then serves `public/rooms/` by itself (`scripts/rooms/base.mjs`) |

`download.mjs` fetches each file from storage and keeps it only if its SHA-256 is the one in `lib/roomFiles.json`, so a copy on disk is always the set visitors see. A file already there with that hash is skipped. It needs no key.

`npm run check` fails if a file in `public/rooms/` differs from the manifest: a set packed and not published yet. Publish it (above), or download the published one again.

`npm run check` also runs `node scripts/rooms/check-manifest.mjs` (CON-56). With the base pointing at storage it HEADs every entry, so a set that was rebuilt and never published, or published as a different byte, fails the build before a visitor hits a 404. The message names the file, the URL, the HTTP status and, when storage answers a size, the size difference; then the fix. It needs internet from wherever it runs (CI, a laptop). With the base `/rooms/` it only checks each entry has a path, a sha256 and a size.

### Moving the sets to storage (one time, owner)

1. Apply `supabase/migrations/20261215000001_room_sets_bucket.sql` to the project (see `db.md`).
2. Run the publish command above with `--yes`, and commit `lib/roomFiles.json` on a branch.
3. Check the preview: `npm run e2e:studio` against it says each set is downloaded from storage.
4. Done in CON-53: `public/rooms/*.glb` and `*.hdr` left the working tree and are in `.gitignore`. Git history is not rewritten (that is a separate owner decision, ADR 0003).

## Product pictures from a render batch

Product pictures (not room sets) follow ADR 0013: each one says which choices it shows, and nothing goes live until a person approves it. The batch format and every rule are in `docs/catalogue/RENDERS.md`. The usual run, on the atelier computer with the keys of the database you mean (live needs the owner's yes):

```sh
node scripts/catalogue/import-batch.mjs ./renders/<batch>             # checks only; one problem refuses the batch
node scripts/catalogue/import-batch.mjs ./renders/<batch> --upload    # uploads, lists them as proposed
# approve each one: Admin › Produits › Studio photo
node scripts/catalogue/check-images.mjs                               # read-only: every product's pictures, every file's size
```

`import-batch.mjs` says "changed by someone else meanwhile" when someone saved the product during the import: run it again, files already sent are kept.

## The catalogue's mirror film (CON-368)

The film at the top of the catalogue, for every visitor since the owner approved it on 2026-12-22 (CON-369). Category pages show it too since CON-425 (the owner's request): it belongs to `app/[lang]/catalogue/layout.tsx`, which stays while the category changes, so picking a filter never restarts it. Each category's own photo (`cover` in `lib/shop/catalog.ts`) is still used on the home and "create" pages. The film: 12 of our mirror outlines (`lib/sketch.ts`, the studio's shapes) on a drum that turns half a turn in a dark plaster room, lit warm. The drum looks the same after half a turn, so the 8 s loop has no seam. Seeded: every run makes the same film.

```sh
CHROME=… FFMPEG=… node scripts/opening/render.mjs   # about 30 s on a laptop; --keep <dir> keeps the frames
```

It writes `public/opening/`, committed and served from Vercel's static files, never from Supabase storage (CON-259):

| File | What | Budget | Now |
|---|---|---|---|
| `mirrors-16x9.mp4` | the film, wide, 1280×720, H.264 CRF 32 | 400 KB | 382 KB |
| `mirrors-16x9.webp` | the film's first frame, 1920×1080: the main photo of the catalogue and its categories, shown before the video and instead of it under reduced motion, Save-Data or a slow link | 60 KB | 23 KB |

H.264 only: it plays on every phone and fits the budget. AV1 waits until it measurably wins on a mid-range Android (the issue's rule). One wide film serves phones too: the catalogue banner is wider than tall on a 390 px screen, so a 4:5 crop was cut off anyway.

The other opening the owner saw, a wall of real product photos drifting sideways, was taken off the site on 2026-12-22. It is kept, working, on the branch `archive/catalogue-product-wall` (`components/shop/CatOpening.tsx`, its CSS in `app/galerie.css`, its e2e in `scripts/e2e/openings.mjs`, behind `?opening=wall`). To bring it back, start from that branch's files, not from memory.

## The film of the room behind the 3D door (CON-454)

Once round the furnished room like a small drone (`filmPose` in `lib/door.ts`), 20 s, a seamless loop. The live studio takes over standing exactly where the film is, so film and studio must match: film again when `ROOM` in `components/home/StudioDoor.tsx`, `filmPose` in `lib/door.ts` or the riad living room changes.

```bash
node scripts/studio/door-film.mjs http://localhost:3112 /tmp/film
# for wide 1440:900 and tall 720:1558; the colours are named, or browsers show the film brighter than the room
V="scale=1440:900:flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p"
C="-color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -g 96 -movflags +faststart -an"
ffmpeg -framerate 24 -i /tmp/film/wide/%04d.jpg -vf "$V" -c:v libsvtav1 -crf 48 -preset 5 $C public/studio/drone-wide-av1.mp4
ffmpeg -framerate 24 -i /tmp/film/wide/%04d.jpg -vf "$V" -c:v libx264 -crf 32 -preset slow $C public/studio/drone-wide-h264.mp4
```

The first picture of each is `public/ambiance/studio-drone.webp` and `studio-drone-tall.webp` (then `node scripts/photos/colours.mjs`). AV1 1.5 MB, H.264 2.1 MB: one of the four is sent, once the section is on screen.

## The home hero's film (CON-412)

A mirror being made, a seamless loop, modelled and rendered in Blender. Version 7 (21 s) has a wide and a vertical cut (CON-423, CON-427), version 5 (25 s) too (CON-412, CON-415). The owner picks the film in the admin, Réglages, "Page d'accueil" (CON-424, ADR 0037): both versions stay in the repo. The full HD masters (about 15 MB each) and the Blender sources are not in the repo: they are in the Claude project's files (`interya-hero-film-v7-fullhd.mp4`, `interya-hero-film-v7-phone.mp4`, `interya-hero-film-fullhd.mp4` and `interya-hero-film-phone.mp4` for version 5, `hero-film/`). The site's copies are cut from the masters:

```sh
# version 7, wide. A new film gets a new file name: browsers keep the old file for a day
ffmpeg -i v7.mp4 -an -c:v libsvtav1 -preset 4 -crf 42 -g 300 -pix_fmt yuv420p10le -movflags +faststart public/hero/film-v7-16x9-av1.mp4
ffmpeg -i v7.mp4 -an -vf scale=1600:900:flags=lanczos -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart public/hero/film-v7-16x9-h264.mp4
ffmpeg -i v7.mp4 -frames:v 1 -c:v libwebp -q:v 92 public/hero/film-v7-16x9.webp
# version 7, upright
ffmpeg -i v7-phone.mp4 -an -c:v libsvtav1 -preset 4 -crf 42 -g 300 -pix_fmt yuv420p10le -movflags +faststart public/hero/film-v7-9x16-av1.mp4
ffmpeg -i v7-phone.mp4 -an -vf scale=810:1440:flags=lanczos -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart public/hero/film-v7-9x16-h264.mp4
ffmpeg -i v7-phone.mp4 -frames:v 1 -c:v libwebp -q:v 92 public/hero/film-v7-9x16.webp
# version 5, wide
ffmpeg -i master.mp4 -an -c:v libsvtav1 -preset 4 -crf 38 -g 300 -pix_fmt yuv420p10le -movflags +faststart public/hero/film-16x9-av1.mp4
ffmpeg -i master.mp4 -an -vf scale=1600:900:flags=lanczos -c:v libx264 -preset veryslow -crf 27 -pix_fmt yuv420p -movflags +faststart public/hero/film-16x9-h264.mp4
ffmpeg -i master.mp4 -frames:v 1 -c:v libwebp -q:v 92 public/hero/film-16x9.webp   # the still: the first frame, no other
# the upright cut: lighter, for phones on mobile data
ffmpeg -i phone.mp4 -an -c:v libsvtav1 -preset 4 -crf 42 -g 300 -pix_fmt yuv420p10le -movflags +faststart public/hero/film-9x16-av1.mp4
ffmpeg -i phone.mp4 -an -vf scale=810:1440:flags=lanczos -c:v libx264 -preset veryslow -crf 28 -pix_fmt yuv420p -movflags +faststart public/hero/film-9x16-h264.mp4
ffmpeg -i phone.mp4 -frames:v 1 -c:v libwebp -q:v 92 public/hero/film-9x16.webp
```

| File | What | Budget | Now |
|---|---|---|---|
| `film-v7-16x9-av1.mp4` | 1920×1080, for browsers sure they play AV1 | 2.2 MB | 1.9 MB |
| `film-v7-16x9-h264.mp4` | 1600×900, for the others | 3.6 MB | 2.8 MB |
| `film-v7-16x9.webp` | the still | none | 135 KB |
| `film-v7-9x16-av1.mp4` | 1080×1920, for browsers sure they play AV1 | 2.2 MB | 1.7 MB |
| `film-v7-9x16-h264.mp4` | 810×1440, for the others | 3.6 MB | 2.8 MB |
| `film-v7-9x16.webp` | the still, upright | none | 140 KB |
| `film-16x9-av1.mp4` | 1920×1080, for browsers sure they play AV1 | 2.2 MB | 1.9 MB |
| `film-16x9-h264.mp4` | 1600×900, for the others | 3.6 MB | 3.5 MB |
| `film-16x9.webp` | the still; next/image makes the sizes sent | none | 71 KB |
| `film-9x16-av1.mp4` | 1080×1920, for browsers sure they play AV1 | 2.2 MB | 1.8 MB |
| `film-9x16-h264.mp4` | 810×1440, for the others | 3.6 MB | 2.7 MB |
| `film-9x16.webp` | the still, upright | none | 96 KB |

Each screen gets the cut of its shape, after the page has loaded (`lib/heroFilm.ts`). To add a film: put its files in `public/hero`, add it to `HERO_FILMS` there with its `sun` (the seconds when it is too bright for the words), and give it a name in `app/admin/(app)/settings/home/FilmForm.tsx`, in French and English. Then choose it in the admin of a local build and run `scripts/e2e/hero-film.mjs` at 1440×900, 390×844, 360×640 and 768×1024: it measures every word against the shade in `components/home/home.css`.
