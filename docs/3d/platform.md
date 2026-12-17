# The 3D studio: how it works and where it is going

The studio (`/fr/creer`, `/fr/pieces/<room>`) lets a client place one piece on a wall in a furnished room and change it. The detailed design of the current version is in `../specs/2026-11-26-visualizer-v3-design.md`.

## How it works today

| Part | Where | Notes |
|---|---|---|
| State | `components/studio/useStudioState.ts` | Everything is in the page address: piece, sizes, room, style, décor level. Copying the address shares the design. The hook reads and writes the address through the design document. |
| Design document | `lib/design/document.ts` | One versioned value (`v`, room, style, décor, floor, wall, wall size, `items[]`; each item is a piece spec with its place and tilt). `fromAddress` reads any studio address into it, `toAddress` writes the address back, `parseDocument` checks one kept as JSON with the same limits as a link. |
| Piece specs | `lib/mirror.ts`, `lib/shop/pieces.ts` | Mirror, neon, art, wood, wallpaper. Each has a typed spec and an address format. The format's version and upgrade steps are in `lib/linkVersion.ts`. |
| Scene | `components/studio/Scene.tsx`, `rooms.tsx` | three.js through @react-three/fiber and drei. |
| Placement | `lib/placement.ts`, wall fill, wall sizes | One piece, one wall. |
| Neon sign | `components/studio/NeonModel.tsx`; `lib/neonPath.ts`, `neonTube.ts`, `neonPlate.ts`, `neonGlow.ts`; letterings in `components/neon/faces.ts` and `lib/neon/fonts.ts` | The words are drawn in the chosen lettering, thinned to their centre lines and bent into one round tube. The plate is cut round the words, or is a clear or black rectangle. The glow on the wall is worked out once per sign and kept in a texture. The sign reads the room's hour (`roomLight.ts`): at night the tube is near white with colour at its edges and lights the wall; by day it reads as solid colour and the wall glow nearly vanishes. Effects: steady, pulse (`pulseLevel`, 3.2 s), glitter. A visitor who asks for less motion gets a still sign. |
| Quality | `lib/deviceTier.ts`, `lib/quality.ts` | Tier 0–2 from the device. Steps down while running if frames drop. |
| Failure | `components/studio/FlatView.tsx`, used by `Studio.tsx`; `Scene.tsx` listens for `webglcontextlost` | If WebGL is lost, a flat picture replaces the 3D. |
| Export | `lib/exportSize.ts` | Saves a picture of the scene. |
| Room sets | The `room-sets` storage bucket (`lib/roomFiles.json`), built by `scripts/rooms/`; not in git | Full and lite version per room, plus a light probe. Size budget enforced. See `../runbooks/assets.md`. |
| Price | `lib/shop/pricing.ts` | Opened from a product, a piece costs the catalogue price plus what the client's changes add (CON-278). Made from nothing, it is an estimate, and the atelier quotes. |

## Strengths

- One price function, shared with the server.
- Quality adapts to the device.
- There is a fallback when 3D fails.
- Room sets are rebuilt from scripts, and their size is checked on every `npm run check`.

## Gaps, by area

| Area | State | What is missing |
|---|---|---|
| Saving | Partly ready (CON-18) | The database side is done: table `designs`, reached only by a private token through `save_design`, `open_design` and `update_design` (`supabase/migrations/20261215000002_designs.sql`). The studio has no save button yet (CON-19). An order still keeps only the address, at most 600 characters. → ADR 0001 |
| Several pieces | Done (CON-32) | Up to four pieces on a wall (one mirror, one wallpaper), never overlapping; the address adds each extra piece as `more=`; one cart line per piece, each priced by `priceFor`. → ADR 0024 |
| Versioning | Fixed (CON-16) | The address has a format version: `lib/linkVersion.ts`. No `v` means version 1. Golden tests in `lib/linkFormat.golden.test.ts` prove old addresses open the same piece. |
| Assets in git | Weak | Room sets are committed. → ADR 0003 |
| Performance in the field | Not measured | No frame rate or time-to-visible numbers from real phones. → `../quality/METRICS.md` |
| Online order to workshop | Missing | → ADR 0002 |

## Direction

1. **A design document** (ADR 0001). The document type and its address codec exist (CON-17, `lib/design/document.ts`); saving it is next.
   - Contents: a versioned JSON with room, style, décor, wall, and `items[]`. Each item holds a piece spec and its placement.
   - The studio reads and writes it.
   - The address becomes one way to store it.
   - Old addresses keep loading.
   - Saved by private link; copied into orders and quotes.
2. **Remaining visualizer v3 phases** (see the spec):
   - close-up
   - photo HD
   - AR
   - the client's own wall from a photo
   - polish
3. **Several pieces on a wall**: done (CON-32, ADR 0024).
4. **A room designer** for whole rooms, later. It reuses the same document, scene, pricing and assets. It is not started until 1 and 3 are done.

## Open questions, to check when the work starts

- AR on iPhone and Android: which format, and which phones.
- Phone heat and battery over a long session.
- Can someone else rebuild every room set on another machine? Blender version, sources still online.
- Caching of room sets once they move out of git.

## Answered

- **What a screen reader user gets from the 3D canvas (CON-31, 2026-12-16).** The canvas is an image (`role="img"`). Its name says what it shows: for a mirror, the shape, the size and the room ("3D preview: arch mirror, 80 × 160 cm, in the living room"); for another piece, the piece and the room. Every choice is also written out in the order summary, as text. Dragging the piece on the wall reads its new position aloud. Without WebGL, the fallback message is plain text. The furniture-loading note is hidden from screen readers, because the room's furniture changes nothing in the order. `scripts/e2e/screen-reader.mjs` checks all of this.
