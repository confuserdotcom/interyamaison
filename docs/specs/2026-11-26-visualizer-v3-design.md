# Visualizer v3: from a toy to a showroom, and into the client's own home

Status: approved 2026-11-26. Supersedes the "Out of scope" line of `2026-11-18-visualizer-v2-design.md` (photos of the wall and AR are now in scope).
## Context

The 3D studio (`/configurateur` for mirrors, `/creer` for neon, wall pieces and wallpaper) reads as
"unfinished, childish, a simulation". A client can't picture the piece in their home from it.
Root causes, from the code:

1. **Every room is built from basic shapes.** `components/studio/rooms.tsx` draws the sofas,
   tables, beds and clothes from `Box`, `Soft` (RoundedBox), `Cyl` and `Ball`. The textures are
   generated in code (`lib/procTex.ts`). This is the main "toy" signal.
2. **Flat, game-like light.** `Scene.tsx` uses one ambient light, two directional lights and a
   Lightformer environment. There is no light bouncing between surfaces and no shading where
   surfaces meet. The window is an unlit flat plane (`meshBasicMaterial`) and the ceiling is an
   unlit flat colour.
3. **The mirror reflects the toy.** The glass (`MeshReflectorMaterial`) is accurate, but what it
   reflects is the box room. A mirror is judged by its reflection.
4. **Dollhouse camera.** The orbit camera has a 52° field of view and sits up to 3.95 m away
   (`lib/camera.ts` `ORBIT` and `HOME`). People don't look at walls that way.
5. **The person is made of capsules** (`Person.tsx`). Neon is a canvas texture on a plane
   (`PieceModel.tsx`).
6. **Few options.** There are 7 rooms in one style, 6 wall paints and a day/evening switch. There
   is no AR and no way to use a photo of the client's wall. Both were "out of scope" in the v2
   spec, and this plan overrides that.

**Decisions (from the user):** real realism plus the client's own wall; 2–5 MB per room; both
surfaces; Blender baking allowed.

**Outcome:** rooms that read like an interior photograph, a near-photographic "Photo HD" render, the
piece at true scale on the client's real wall through phone AR, and the piece placed into a photo
of their wall.

## Principles (replacing v2's "the room is code")

- **The shell stays in code. Furniture is real.** The walls have to keep resizing (spec D:
  150–800 × 200–400 cm), so they can't be baked. Walls, floor and ceiling stay procedural, but use
  scanned CC0 materials. Furniture, décor and lights become GLB *sets* built and light-baked in
  Blender. Each object carries its own baked shading and its own baked floor-shadow plane, so the
  existing `Fit` logic can still slide or hide it.
- **Progressive.** Today's code rooms become level 0. They draw instantly, then the GLB set fades
  in once it has loaded. Nothing ever waits on the network.
- **Budget:** at most 5 MB per room (GLB with meshopt or Draco geometry and KTX2 textures). A
  script enforces it.
- **Phones get the same scene,** with the existing tiers (`lib/quality.ts`) extended. The new
  passes switch off on tier 0.
- **Pure maths in `lib/`, tested with Vitest.** Components only draw. This is the existing house
  rule.
- Only finishes and options the atelier actually makes. The owner confirms the list before any new
  frame or glass option is added.

## Performance: what each device gets

**The key idea:** baking moves realism off the device. Shading where surfaces meet, bounced light and
furniture shadows are computed once, in Blender, and stored in textures. Drawing them on a phone
costs one texture read. So a low-end device still gets most of the realism. It loses only the
*live* extras (screen-space shading, bloom, a sharp reflection), never the baked look. Today's
room relies on live lights for everything, so the new one can be *cheaper* per frame than the
current one.

### Device classes and what they get

| | High: desktop with a dedicated graphics card, Apple M-series | Mid: Intel Iris Xe laptop, iPhone 12+, Pixel 7 | Low: Intel UHD 620 laptop, Galaxy A1x/A2x, iPhone SE 2 | No WebGL / context lost |
|---|---|---|---|---|
| Start tier (`lib/quality.ts`) | 2 | 1 | 0 | n/a |
| Room download | full set, 2K textures, ≤ 5 MB | full set, 1K textures, ≤ 3 MB | lite set (LOD1 meshes, 1K/512 textures), ≤ 1.5 MB | none |
| Baked light and shadows | yes | yes | yes | n/a |
| Screen-space shading (N8AO) | full res | half res | off (baked shading only) | n/a |
| Live shadow map | 2048, mirror or piece only | 1024 | 512 | n/a |
| Mirror reflection | 1024, live | 512, live | 256, redrawn only when the camera stops | n/a |
| Bloom, colour grade | yes | yes | grade only (the LED glow is already a mesh) | n/a |
| Pixel density (dpr) | 2 | 1.5 | 1 | n/a |
| Triangle budget | ≤ 600k | ≤ 300k | ≤ 120k | n/a |
| Draw calls | ≤ 150 | ≤ 120 | ≤ 80 | n/a |
| GPU texture memory | ≤ 256 MB | ≤ 128 MB | ≤ 64 MB | n/a |
| Frame target | 60 fps | 60 fps desktop, ≥ 30 fps phone | ≥ 30 fps | n/a |
| Photo HD (path tracer) | ~10–20 s | ~30–60 s, fewer samples | hidden; the raster HD export is used instead | n/a |
| AR on the wall | native viewer | native viewer | native viewer (costs no web GPU: the best path for low-end) | still available on phones |
| Photo of my wall | yes | yes | yes (one photo plane plus the piece: cheap) | flat 2D overlay on the photo (canvas homography) |
| Fallback | | | | `FlatView` (existing) |

### How it gets there

1. **Pick the right tier at the start, not after stuttering.** `lib/deviceTier.ts` (tested with a
   table of real GPU names) reads the GPU name (`WEBGL_debug_renderer_info`), the number of CPU
   cores, `deviceMemory` and screen size to choose tier 0, 1 or 2. `lib/frameRate.ts` steps
   up or down after that (it replaced `PerformanceMonitor`, CON-261). Today every device starts at tier 1 (`START_TIER`).
2. **Draw only when something changes.** `<Canvas frameloop="demand">` with `invalidate()` calls
   from orbit damping, drag, the pendulum swing, the set fade and the time-of-day slider. A still
   scene then uses zero GPU, which saves phone battery and heat. Today the scene redraws 60 times a
   second, always.
3. **Assets sized per tier.** `scripts/rooms/pack.mjs` writes two files per room,
   `<room>.glb` (full) and `<room>-lite.glb`. KTX2 textures stay compressed on the GPU, about 4–8×
   less memory than JPEG or PNG. They are decoded in a worker, so the page doesn't freeze.
   Meshopt geometry decodes in about 20 KB of wasm.
4. **Fewer draw calls.** In Blender, the static set is joined by material, and repeats (books,
   leaves, chairs) become instances. The set adds no live lights: lamps are baked emissive plus one
   live light at most.
5. **Cheaper reflection.** The mirror's reflection camera sees the room on its own layer, without
   small décor. It uses the lite set on tier 0 and is redrawn only on change, which is
   `frameloop="demand"` again.
6. **Network-aware.** With `Save-Data` on or a 2G/3G connection (`navigator.connection`), the page
   stays on the level-0 code room and offers a "Charger la pièce réaliste (1,5 Mo)" button. Files
   have hashed names and `Cache-Control: immutable`, so a second visit downloads nothing.
7. **Heavy code only on click.**
   - `three-gpu-pathtracer` (about 150 KB gzip) loads only on "Photo HD".
   - `@google/model-viewer` (about 250 KB gzip) loads only on "Voir sur mon mur".
   - The photo-of-wall code loads only on upload.
   - The studio's first-load JavaScript grows by ≤ 30 KB gzip (N8AO, SMAA and LUT are in the
     postprocessing package already loaded).
8. **Memory safety:**
   - GLB sets and textures are disposed on room change (`useGLTF.clear` plus texture `dispose`).
     Only the current room and the next room's lite set are kept.
   - iOS Safari kills tabs around 1–1.5 GB. The tier 0 and 1 budgets stay well under it, and the
     existing context-lost handling restarts cleanly.
9. **First frame never waits.** The level-0 code room draws in under 1 s as today. The set streams
   in after the first frame on idle (the `useReal` pattern).

### How it's measured
- **Deterministic checks in CI.** Headless Chrome uses a software GPU, so frame rates there mean
  nothing. Instead, an e2e test reads `renderer.info` (triangles, draw calls, textures) for every
  room × style × tier and fails over budget. `budget.mjs` fails on file size, and the bundle
  report covers the JS limit above.
- **Real frame times on real devices**, recorded in `docs/perf/v3/`: median and 95th-percentile
  frame time, time until the set loads on simulated 4G, and peak memory. Devices: MacBook Air M1,
  a Windows laptop with Intel UHD 620, iPhone SE 2, iPhone 13, Galaxy A14 or A15, Pixel 7a.
- **Gate:** no phase merges if the low-end median frame time is worse than the P0 baseline, or if
  4G set-load time is over 4 s (lite) or 6 s (full).

## Phases (one PR each; every PR ships alone and leaves the studio working)

### P0. Baseline (half a day)
- `scripts/e2e/baseline.mjs`: screenshots of every room × day/evening × 1440/390, for both
  `/configurateur` and `/creer`. Records FPS on desktop and with the throttled mobile profile.
  The results are saved under `docs/perf/v3-baseline/` so before and after can be compared.

### P0.5. Performance foundation (before anything gets heavier)
- `lib/deviceTier.ts` sets the start tier.
- `frameloop="demand"` plus `invalidate()` at every place something moves (orbit, drag, pendulum
  in `MirrorModel`, `CameraRig` flights, neon RGB cycle).
- Extend `lib/quality.ts` with `ao`, `setLod`, `reflectStatic`, `maxTris` and `maxCalls`.
- An e2e test that checks the `renderer.info` budgets.
- This alone makes today's studio cooler and smoother on phones.

### P1. Light, lens and post effects (no assets yet; biggest win per hour)
- **Camera:** the start shot moves to eye level (1.55–1.6 m), with the field of view down to
  about 40°, roughly a 35 mm lens. The orbit becomes "standing in the room": a shorter maximum
  distance, a narrower up/down range, and a little sideways movement allowed. Update `ORBIT` and
  `HOME` in `lib/camera.ts` and `FOV` in `lib/closeup.ts`. Their tests keep passing: every pose
  stays in the room and the corner stays in frame.
- **Post effects** in `Scene.tsx`, mirrored in `exportImage.ts` so the exported file matches the
  screen. The `N8AO` pass (shading in corners and contact points, in `@react-three/postprocessing`),
  `SMAA`, a soft vignette and a per-room colour grade (`LUT3D`, a small `.cube` file per mood).
  `Bloom` stays as it is.
- **Time of day replaces the evening switch.** `lib/daylight.ts` (tested) maps a slider position
  (morning, midday, golden hour, evening, night) to the sun direction, colour, strength, exposure,
  sky colour and whether the lamps are on. The sun comes in through the window, so window-shaped
  light falls on the floor and wall. The window becomes a glazed pane with a frame and an outside
  view: a CC0 HDRI shown through it, and the same HDRI lights the room. `View.evening` becomes
  `View.hour`. Old links that carry the evening value map to "evening".
- **Physical light:** the ceiling gets a real material plus a cornice. The lamps become real
  lights with falloff.

### P2. Asset pipeline
- Install Blender with `brew install --cask blender`. Run it headless:
  `blender -b -P scripts/rooms/build.py -- <room>`.
- `scripts/rooms/`:
  - `sources.json`: every CC0 model and texture with its URL and licence (Poly Haven, ambientCG).
  - `fetch.mjs`: downloads them into an ignored cache.
  - `build.py`: places the set from `layouts/<room>.json`, makes the second UV set, bakes in
    Cycles (shading from all sides plus bounced light into a lightmap of 1–2K per set), and bakes a
    shadow-catcher plane per object group. It also renders a 360° light probe from the mirror's
    position. It exports `public/rooms/<room>.glb` and `public/rooms/<room>-probe.hdr`.
  - `pack.mjs`: compresses textures to KTX2 with `@gltf-transform/cli` (ETC1S for colour, UASTC
    for normal maps), geometry with meshopt, and dedupes.
  - `budget.mjs`: fails if a room is over 5 MB. It runs in `npm run check`.
- The KTX2 transcoder goes in `public/basis/`. A loader hook in `components/studio/materials.ts`
  sits next to `useReal` and follows the same pattern (idle fetch, shared once per visit).
- Licences are listed in `public/materials/LICENSES.md`.
- **As built (P2):** `pack.mjs` writes WebP textures (1024 px full, 512 px lite) and meshopt
  geometry. KTX2 was tried with KTX-Software 4.4.2 on the living set and lost on both size and
  quality (PSNR against the 1K sources, worst texture):

  | | full | lite | colour | normal |
  |---|---|---|---|---|
  | WebP q80 (shipped) | 3.27 MB | 1.21 MB | 34.8 dB | 34.0 dB |
  | KTX2 ETC1S q128 | 4.99 MB | 1.94 MB | 29.2 dB | 26.8 dB |
  | KTX2 ETC1S q255 | 6.69 MB | 2.61 MB | 29.9 dB | 27.9 dB |
  | KTX2 UASTC normals (λ 8) + ETC1S | 11.3 MB | 3.62 MB | | |

  Its one win is GPU memory (about 8× less once uploaded). That is checked against the tier
  budgets with `renderer.info` in P3; if a tier goes over, the fix is smaller textures for that
  tier, not KTX2. The
  ambient-occlusion bake is one atlas per room on the second UV set, attached by `pack.mjs` as
  every material's occlusion map. Each piece is capped in triangles (12k full, 4k lite). The
  living set: 3.06 MB full plus a 0.5 MB probe, 1.21 MB lite. `lib/roomSet.ts` (tested) picks the
  file per tier and holds back on Save-Data or 2G/3G; `useRoomSet` loads it. Swapping it into the
  room is P3.
- The layout JSON reuses today's positions from `rooms.tsx`, so `Fit`, `furnitureOf` and the
  under-mirror surface heights (`ROOMS` in `lib/rooms.ts`) stay true.

### P3. Rooms rebuilt: living room first, then review with the user, then the rest
- **Shell (code, `rooms.tsx` `Shell` and `Plaster`):** scanned materials replace the procedural
  ones in `surfaces.ts`:
  - tadelakt or lime plaster on the walls, still tinted by the wall paint;
  - floors in oak herringbone, wide oak, terrazzo, travertine, zellige and concrete;
  - a skirting board with a profile, a door frame, a cornice and a ceiling rose.
- **Set (GLB):** each room is furnished with real models (sofa with fabric, side tables, books,
  ceramics, rugs, lamps, plants, curtains). It keeps today's layout so the furniture under the
  mirror stays at the same height. The room's probe HDR becomes the `envMap` of the frame metals
  and the GLB, so the room's reflections match the room.
- **`Room`:** draws the level-0 code room, then swaps to the GLB set with a 300 ms fade (instant
  with reduced motion). `Fit` runs on the GLB's top-level children unchanged.
- Order: living first, then a review with the user (screenshots compared with P0), then hall,
  bedroom, bath, office, salon, shop.
- **As built (P3, living set):**
  - `Room` takes `setUrl` from `Scene`. The set size (full or lite) is chosen once, from the tier
    the device starts on, so the frame-rate monitor never triggers a second download.
  - The set fades in over the code console, sofa and plant, then those code pieces unmount. The
    rug and lamp stay in code because the set has none yet.
  - Each GLB top-level node is a direct child of `Fit`, so `Fit` slides or hides it like a code
    piece.
  - Set meshes stay out of the live shadow map: each piece carries its own baked floor shadow.
    The contact shadow drops to half strength once the set shows.
  - Cost (`scripts/e2e/budget.mjs`, draw calls by tier 0 / 1 / 2):
    | | tier 0 | tier 1 | tier 2 |
    | living with set | 177 | 217 | 214 |
    | code rooms | 75–102 | 108–136 | 105–133 |
    Every room was already over the call budgets before P3. The set is only 17 primitives, but
    it is drawn in the main view, the mirror's reflection and the contact-shadow pass. To fix in
    P9: keep the set out of the contact-shadow pass on a layer, merge the shadow decals into one
    mesh, and add the e2e budget check to CI once the numbers pass.
- **As built (P3, hall set):** the console, a ceramic vase, a wooden bowl, a painted bench and a
  potted plant (`layouts/hall.json`). The coat pegs, coat, door, runner and umbrella stand stay
  in code. The swap is shared: `WithSet` in `rooms.tsx` draws a room's code pieces until its set
  has faded in. Sizes: 2.85 MB full plus a 0.36 MB probe, 1.48 MB lite. Draw calls: 156 at
  tier 0 and 188 at tier 2.
- **As built (P3, bedroom set):** a carved commode under the mirror (top at 84 cm) with a
  ceramic vase and an alarm clock, a gothic bed and a nightstand (`layouts/bedroom.json`). The
  real bed has tall posts and the default camera (`HOME`, z 4.19) stood over the old code bed, so
  the bed now has its head on the left wall, in code and in the set alike. The lamp glow, the
  curtains and the rug stay in code. Sizes: 2.24 MB full plus probe, 0.90 MB lite. Draw calls:
  155 at tier 0 and 190 at tier 2.
- **As built (P3, bath set):** Poly Haven has no bath fixtures, so the basin, tap, counter slab,
  towel rail, bathtub, shower screen and mat stay in code. The set brings a wooden vanity under the
  slab (its top at 0.81 m), a vase on the slab, a stool by the bathtub, a basket under the towel
  and a plant (`layouts/bath.json`). Sizes: 3.18 MB full plus probe, 1.48 MB lite. Draw calls:
  184 at tier 0 and 219 at tier 2.
- **As built (P3, office set):** Poly Haven's modern wooden cabinet (fitted to 0.71 m high, so
  about 2.55 m wide) with a potted plant and a brass vase on top, a painted wooden table as the
  desk under the window with a classic laptop, a dining chair facing it, and a worn wooden
  bookshelf turned against the side wall. The desk and chair moved from the room's middle to
  x -1.4, z 4.85, clear of the start camera. The floor lamp and the rug stay in code. Full set
  plus probe 3.24 MB, lite 1.31 MB; draw calls 161 at tier 0 and 194 at tier 2.
- **As built (P3, salon set):** the stations (counter, chairs, globe lights) follow the mirror
  count, so they stay in code. The set holds the back of the room: Poly Haven's sofa 03 as the
  waiting sofa under the wide window, a painted wooden cabinet as the reception with a ceramic vase,
  a mid-century lounge chair on the left wall and the hall's potted plant (the first plant pick,
  potted plant 01, put the lite set at 1.83 MB). The reception moved to x 2.2, z 4.7, clear of the
  start camera. Full set plus probe 2.89 MB, lite 1.48 MB; draw calls 200 at tier 0 and 232 at
  tier 2.
- **As built (P3, shop set):** the clothes rail on the mirror wall, the fitting-room curtain, the
  folded clothes and the rug stay in code. The set brings a wooden stool to try shoes on (it
  replaces the code pouf), Poly Haven's worn metal rack as the open shelving on the left wall, a
  drawer cabinet as the counter with a brass vase, and the potted calathea (`layouts/shop.json`).
  The counter moved to x 2.1, z 4.75, right of and behind the start camera. Full set plus probe
  2.38 MB, lite 0.85 MB; draw calls 165 at tier 0 and 197 at tier 2. With the shop, every room has
  a set; the over-budget draw calls carry to P9. P3's shell part (scanned walls and floors,
  mouldings) was not built with the sets: the floors and the plaster came with P4 (below); the
  profiled skirting, door frame, cornice and ceiling rose are still to do.

### P4. More choices that help the client picture it
- **As built (P4, floors):** six floors in the spec and the link (`fl`, written only when not the
  room's own; each room's own floor is in `ROOMS`): oak herringbone, wide oak planks, terrazzo,
  travertine, zellige and polished concrete. Five are CC0 scans (Poly Haven, ambientCG; 1024 px
  WebP, 796 KB for all five plus the plaster), fetched when idle, only the floor on show; zellige
  has no CC0 scan and stays drawn. The walls get a scanned lime plaster's roughness and normal under
  their paint. Picker in the wall tab with 64 px swatches; FR/EN copy in `studioCopy.ts`.
- **As built (P4, décor):** three levels in the spec and the link (`dc`, written only when not
  "styled", kept from room to room): empty room (no set drawn), furnished (the set without its
  "lived-" pieces) and lived-in (all of it). The lived-in props (a tea set, books, a binder, a
  basket, candles, a box; Poly Haven CC0) are named `lived-*` in each layout and ship in the same
  GLB, so switching levels downloads nothing. `build.py` bakes them into the AO in a second pass and
  keeps them out of the probe, so furnished stays lit as before. The lite sets leave them out
  (`pack.mjs`): with them, five of seven went over 1.5 MB, so on slow phones lived-in looks like
  furnished. `pack.mjs` also loosens its simplification error step by step (to 0.016 full, 0.032
  lite) and caps the lived props at a third of a piece's triangles.
- **Style axis:** Moderne, Riad (zellige wainscot, carved cedar, brass lanterns), Japandi, Minimal.
  Each style is its own set per room, one file per style (`<room>-<style>.glb`, its lite twin and
  its probe), so a buyer downloads only the style they look at. Moderne is today's sets
  (`<room>.glb`). A room not yet built in a style shows its moderne set, and the style chips appear
  only once a second style is built somewhere (lib/roomSet.ts `STYLE_SETS`). This adds `style` to
  the spec and the link (`st`), written only when it isn't moderne, and kept from room to room.
  Riad: the zellige wainscot, brass lanterns and mashrabiya are drawn in code; the carved cedar
  panels are code geometry with one carving normal texture baked in Blender; the soft furniture
  (poufs, low sofa, rug, tray table) comes from free models.
- **As built (P4, styles, living room):** Riad, Japandi and Minimal living rooms, each its own
  set (`living-<style>.glb`, lite, probe), all within budget (full + probe 2.97 to 4.64 MB of 5
  once the lived-in props were added, lite at most 1.14 MB of 1.5). Furniture Poly Haven lacks is built in Blender by `scripts/rooms/proc.py`
  under CC0 scanned textures: Riad's cedar console, seddari, kilim, poufs and tray table;
  Japandi's fluted oak sideboard, low sofa, low table, zabuton and jute rug; Minimal's limestone
  console, square-armed linen sofa and wool rug. Each style's dress on the walls is drawn in code
  so it follows the wall the buyer types: `riad.tsx` (zellige wainscot, cedar frieze, mashrabiya,
  brass lanterns), `japandi.tsx` (shoji, oak slat wall, paper lanterns), `minimal.tsx` (one
  colour-field canvas, a black globe floor lamp); their lights come on with the evening lamps.
- **As built (P4, styles, every room):** the hall, bedroom, bath, office and salon followed, made
  by a generator instead of by hand. `scripts/rooms/slots/<room>.json` names each room's places
  (under the mirror, the seat, the rug, the plant corner) and the role each place plays;
  `scripts/rooms/kits.json` says which piece plays each role in each style; `gen.mjs` writes
  `layouts/<room>-<style>.json` from the two (the living room's three stay hand-written). A slot
  can be kept to some styles (`only`), drop a kit item (`drop`) or keep one side of a surface
  clear (`clear: "right"`), and a `fixed` slot places the same piece in every style. All 24 sets are within budget: full plus probe from 2.01 MB (salon, Minimal) to 4.86 MB
  (bedroom, Riad), lite at most 1.49 MB (bath, Japandi). `lib/roomSet.ts` lists the rooms each style
  is built for (`STYLE_SETS`); the link keeps `st` when it isn't the default.
  - The bath candles were a lived-in prop in the Moderne bath only, so they never showed in the
    default décor and were missing from the generated styles. They are now a `fixed` slot (one
    brass candleholder, `part` of the Poly Haven model: the whole set of three put two baths over
    budget) on the right of the basin, in all four styles.
  - The shop keeps its Moderne set in every style, by choice (2026-12-03): a shop is fitted to its
    brand, not to a home style. Picking another style there shows the Moderne shop.
- **Floor choice** (the six scanned floors), **décor level** (bare, styled, lived-in) and wall
  paint kept as it is.
- The panel lives in `WallPanel.tsx` / `ViewPanel.tsx`, with copy in `studioCopy.ts` (FR and EN).

### P5. The product itself, up close
- **Mirror** (`MirrorModel.tsx`):
  - mitred joints and grain direction per side on wood;
  - edge wear and slight unevenness on brass (an extra roughness map);
  - a green glass edge, and silvering visible at the bevel;
  - a real stand-off from the wall, with its shadow gap;
  - a visible hanging cleat when the mirror swings.
- **Glass options:** only types the atelier sells. Antique or foxed glass if offered, confirmed
  with the owner first.
- **Neon** (`PieceModel.tsx`): the canvas plane becomes real tubes. The glyph outlines are
  extruded with a round bevel and an emissive core, on a clear acrylic back plate (physical
  transmission) with metal stand-offs and a cable to the floor. The light it throws on the wall
  stays the additive glow from `lib/glow.ts`.
- **Person:** the capsule figure becomes a CC0 posed mannequin (matte plaster, deliberately not
  photoreal), scaled by height. `lib/visibility.ts` stays unchanged.
- **As built (CON-219, 2026-12-16):** the mannequin is built in code instead of downloaded
  (`lib/mannequin.ts`). It is an artist's plaster mannequin: a turned head, neck and torso, turned
  limbs between ball joints, flat hands and feet pointing at the wall, and no face. It is one
  merged geometry of about 7,300 triangles with one matte material, so it costs one draw call (the
  capsule figure cost 10). Nothing is downloaded and there is no licence to record. The
  proportions, and so the eye height, did not change. `lib/mannequin.test.ts` holds its height,
  breadth, facing and triangle count.

- **Closed (CON-27, 2026-12-20).** What P5 asked for, and where it stands:
  - Mitred joints: a hairline at each corner of an oak or walnut frame built from straight lengths
    (rectangle, square, arch, hexagon, octagon), from the inside corner to the outside one on the
    bisector (`lib/mitre.ts`, tested). Curved frames (oval, sun, organic) are cut in one piece and
    have none. The grain already follows each side (`mouldingUV`).
  - Silvering at the bevel: a 1.2 mm grey metal ring at the chamfer's outer edge.
  - Already built: the green glass edge, the real stand-off with its shadow gap and the rail it hangs
    on (CON-217), the neon's tubes, acrylic plate, stand-offs and cable to the floor, the mannequin
    (CON-219).
  - Dropped on purpose: brass edge wear. The atelier delivers new pieces, so worn brass would show
    the client something they will not get; the scanned brushed finish already gives the metal its
    unevenness.
  - Glass types: only those the atelier sells (clear, bronze, smoked). Antique glass needs the owner
    first and is not offered.

### P6. "Photo HD": near-photographic still
- Add `three-gpu-pathtracer`, loaded only on click. `components/studio/pathTrace.ts` renders the
  current shot progressively, with a progress bar and a cancel button. The mirror glass is swapped
  for a perfect physical mirror (metalness 1, roughness 0), so the reflections are physically true.
  Depth of field is optional.
- It targets about 10–25 s on desktop. Phones use a lower sample count. It falls back to today's
  `capture()` on failure or without WebGL2.
- The output goes through the existing strip and file naming (`exportImage.ts`, `lib/exportSize.ts`).
- **Built, measured and dropped (CON-28, 2026-12-16).** The tracer was built (PR #262, closed
  unmerged; its branch keeps the code and ADR 0021). Measured in Chrome on an Apple M2, on the living
  room at 1440×900 (export 2458×2250): one traced sample costs the GPU about 25–30 s. The tracer
  times its loop on the CPU, which only queues the work, so its "20 s" budget queued minutes of it,
  and reading the picture back then waited for all of it. Two samples took 139 s; 72 samples had
  not finished after 6½ minutes. The page is frozen throughout, and setting up the scene alone held
  the main thread 40 to 60 s. A phone is slower still. A clean picture needs dozens of samples, so
  no budget makes this fit 10–25 s. The HD still stays today's export: the scene drawn again at up
  to 2.5× (`lib/exportSize.ts`, at most 3000 px), 8 jittered frames averaged, through the same post
  chain: 1.3 s on the same machine. Worth trying again only with a WebGPU tracer and a much
  lighter scene.

  Timed again the same day on a Windows laptop (Chrome, Direct3D 11), same view and size. NVIDIA RTX
  4000 Ada: about 33 s of fixed start-up (mostly compiling the tracing shader), then about 0.4 s a
  sample; the button's own budget took 68 s for 102 samples, with a 35 s freeze, against 0.8 s for
  the normal export. Intel UHD, the chip Chrome picks by default on that laptop: 7 min 41 s for 65
  samples, against 4 s. At 390×844 with the phone budget, on the RTX, no sample was finished in time
  and the normal export ran instead. So a strong card does not save it either.
- **What replaced it: the many-light photo (CON-245, ADR 0024).** The download draws the normal view
  48 to 192 times, each lit by one shadow-casting light in another place, and averages the drawings
  (`components/studio/lightPhoto.ts`, `lib/photoLights.ts`). Real soft shadows, no tracer, no new
  dependency. A device too slow for it gets the plain export described above.

### P7. AR: the real piece on the client's real wall
- **`lib/arModel.ts` and `components/studio/arExport.ts`:** build the configured piece on its own
  (the same geometry builders as `MirrorModel` and `PieceModel`, refactored into pure builders) and
  export a GLB with `GLTFExporter`, in metres, at true scale.
- **Viewer:** `@google/model-viewer` is loaded only when the AR button is pressed. It uses
  `ar-placement="wall"` and `ar-scale="fixed"`, with Quick Look on iOS (USDZ generated on the fly)
  and Scene Viewer or WebXR on Android.
- **Desktop:** "See it on your wall" shows a QR code of the current configuration link with
  `#ar`. Opening it on a phone starts AR straight away.

### P8. Photo of my wall
- Upload a photo; it is processed in the browser and never sent. The client drags 4 corners onto
  something rectangular of known size (the wall itself using the typed `ww`/`wh`, or an A4 sheet
  they hold up).
- **`lib/wallPhoto.ts`** (tested): the homography, then the camera pose and focal length from the
  4 points (EXIF focal length as a hint). Synthetic cases are checked against known poses.
- **Render:** the photo is the background. The camera is matched to it. The piece is drawn with a
  shadow catcher on the wall plane. The mirror reflects a blurred, flipped crop of the photo. The
  light colour and strength are estimated from the photo's average.
- Drag-to-place works as before (`useWallDrag`). Export and the request picture use the composite.

### P9. Polish and performance
- Loading: the level-0 room, then the set fades in, with a quiet "affinage" indicator.
- `lib/quality.ts` gains `ao`, `grade` and `setLod`. Tier 0 drops N8AO and uses the low-poly LOD
  of the set.
- Recheck the context-lost fallback (`FlatView`) and reduced motion.
- **As built (CON-31, 2026-12-16).**
  - **Loading.** While the room's furniture set loads and fades in, a quiet note shows over the view: "Affinage de la pièce" or "Refining the room", with a slow brass dot. It appears only after 0.6 s, so a room from the cache never flashes it. It shows at once, without the dot's pulse, under reduced motion, and moves below the close-up's back button when that shows. On a phone it sits in the top-left corner. It is hidden from screen readers. The scene reports it with `onRefine`.
  - **Quality.** `ao` and `setLod` are in `lib/quality.ts`. The colour grade is per room and hour, inside the post pass (`Post`), which tier 0 turns off (`post: false`), so it needs no knob of its own.
  - **Context-lost fallback and reduced motion.** Checked again by `studio.mjs` (the context is lost and the flat view takes over) and `motion.mjs`.
  - **The draw-call budget in CI.** Done in CON-190.
  - **Screen reader.** The canvas is an image named after what it shows, now for every kind of piece (see `docs/3d/platform.md`, "Answered").
- **Draw calls, measured again (2026-12-03).** The 155 to 232 calls quoted in P3 were one-off
  frames: `budget.mjs` read the last frame drawn, and with a draw-on-change view that was the frame
  where the set faded in and the contact shadow, the environment and the probe were rebuilt. A
  steady frame at tier 0 is the mirror's reflection (40 to 51 calls), the sun's shadow map (15 to
  23) and the main view (27 to 40). `budget.mjs` now holds a frame drawn while the camera moves
  (a zoom) to the budget, and prints the still frame beside it.

  Skipping the shadow map while only the camera moves was tried (it saves its 15 to 23 calls) and
  dropped: it broke the LED glow and camera-return checks, and the shadows are being redone with
  the lighting (3D review, 2026-12-03). Per-room numbers are measured again after that. Still to
  try: `quality.reflectStatic` (tier 0) is declared but nothing reads it, because drei's
  `MeshReflectorMaterial` draws every frame; merge the code room's static meshes that share a
  material (the bath's tiles and fittings, the salon's stations); then put `budget.mjs` in CI.

- **Every room within budget (CON-114, 2026-12-15).** Before: tier 0 at 84 to 107 calls (budget
  80), tier 1 at 119 to 146 (budget 120). After, on a zoom frame: tier 0 at 21 to 35, tier 1 at 88
  to 114, tier 2 at 85 to 111. Four changes, none of which changes the still picture:
  - The sun's shadow map is redrawn only when something in the room moves, turns, appears or
    hides, never for the camera alone (`SunShadow` in `Scene.tsx`, `lib/scenePose.ts`). Why the
    first attempt broke: other passes hide meshes for themselves and put them back (the mirror
    hides its own glass, which casts a shadow; N8AO's transparency passes hide every opaque mesh),
    so the room looked changed on every frame, or stale. The room is now looked at once per frame,
    in the first pass that can draw shadows.
  - The mirror's glass is our own `MirrorGlass` (drei's reflector cut down to a sharp mirror). Its
    reflection pass skips every mesh lying wholly behind the glass's plane (the wall it hangs on,
    the measuring lines, a shelf beside it): the tilted near plane dropped their pixels anyway,
    but each still cost a draw call (about 12 in the bath).
  - ~~`reflectStatic` is read: at tier 0 the reflection is held while the camera moves and redrawn
    160 ms after it stops.~~ Undone by CON-261 (2026-12-17): clients saw a frozen mirror. See below.
  - The measuring lines are one mesh instead of six.
  Merging the code rooms' meshes was not needed: their meshes nearly all have a material of their
  own. `budget.mjs` in CI is still to do.

- **The mirror moves again (CON-261, 2026-12-17).** On the live site the reflection froze while
  the camera moved, on every slow-ish device. Two causes: tier 0 held the reflection during a move
  (above), and drei's `PerformanceMonitor` (flipflops 3) counted each step up as a flip, so after
  about 11 s even a steady 60 fps device fell to tier 0 for good. Fixes:
  - The reflection is drawn on every frame at every tier; `reflectStatic` is gone. With it, tier 0
    costs 53 to 75 calls on a moving frame (budget 80), tier 1 91 to 116, tier 2 87 to 113.
  - `lib/frameRate.ts` (tested) replaces `PerformanceMonitor`: it measures only while frames are
    drawn (a pause is not slowness), steps one tier at a time, and stops trying a step that failed
    twice. A device that starts at tier 0 and draws 60 frames a second now climbs to tier 1.
  - `budget.mjs` checks the reflection is drawn again on each frame of a move.

- **Shadows and the night, redone (3D review, 2026-12-03).** The hard shadow seen in the bedroom
  was the sun patch: a flat, additive polygon with a cut edge. It now fades in over a penumbra
  traced back to the window, wider the further the light travels and wider with a low sun. The
  sun's shadow map follows the hour too (`daylight().shadowDark`, `shadowSoft`): firmer at midday,
  fainter and softer morning and evening, never black, and no shadow pass once the sun is down.
  The contact shadow under a GLB set is faint and short, so it no longer doubles the baked one.
  VSM was tried for the softer edge and dropped: its blur passes slowed the e2e runs enough to
  fail them. Evening and night now differ: past the blue hour (`daylight().night`) the sky goes
  black, the room's ambient and environment drop, and the LEDs read stronger (`ledLevels`).

## Critical files
- `components/studio/Scene.tsx`: lights, post effects, environment, camera props, time of day.
- `components/studio/rooms.tsx`: Shell materials, swap from level 0 to the GLB set, styles.
- `components/studio/materials.ts` and `surfaces.ts`: KTX2 and GLB loading, scanned shell materials.
- `components/studio/MirrorModel.tsx`, `PieceModel.tsx` and `Person.tsx`: product detail and the
  mannequin.
- `components/studio/exportImage.ts`: the same post chain as the screen, and the path-trace hook.
- `lib/camera.ts`, `lib/closeup.ts` and `lib/quality.ts`: new lens, orbit and tiers.
- New: `lib/daylight.ts`, `lib/wallPhoto.ts`, `lib/arModel.ts`, `scripts/rooms/*`, `public/rooms/*`.
- A spec goes in `docs/specs/2026-11-26-visualizer-v3-design.md` (it supersedes v2's "Out of
  scope").

## Reuse
- `Fit` in `rooms.tsx`, for resized walls with GLB sets.
- The idle-fetch and shared-promise pattern of `useReal`.
- `closeup()`, `eyeShot()` and `cameraPose()`, with retuned constants.
- `capture()`, `exportSize()` and the strip, for Photo HD and the photo composite.
- `useWallDrag`, for placing on the photo.
- `lib/glow.ts`, for LED and neon wall light.

## Verification
- **Unit (Vitest):** `daylight` (sun angles and lamps for each hour, old link mapping), `wallPhoto`
  (pose recovered on synthetic homographies within 1 cm / 0.5°), `arModel` (GLB dimensions equal
  the spec in metres), and the existing camera, closeup, placement and visibility suites passing
  after the retune.
- **Budget:** `node scripts/rooms/budget.mjs` reports ≤ 5 MB per room, and the JS bundle growth on
  the studio routes is reported.
- **Browser e2e** (existing `npm run e2e:studio`, export, wall-size and custom scripts, plus new
  `daylight.mjs`, `photo-wall.mjs` and `photo-hd.mjs`):
  - real mouse and keyboard at 1440 and 390;
  - no console errors;
  - every room × style draws;
  - the set swaps in;
  - reduced motion means no fade.
- **Visual:** P0 baseline compared with each phase's screenshots side by side, reviewed with the
  user after P1 and after the living room in P3.
- **Performance:** FPS at least equal to the P0 baseline on the throttled mobile profile; tier
  stepping still works.
- **Manual on devices:** AR on an iPhone (Quick Look, wall placement, true scale checked with a
  tape measure) and on an Android phone (Scene Viewer). Photo of my wall tested with three real
  photos.
- Run with the `run` skill or `npm run dev`, and check in Chrome before each PR.

