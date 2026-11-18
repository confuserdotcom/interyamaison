# Visualizer v2: realism, close-up, export, people, own designs, wall size

Status: approved 2026-11-18. Built in seven steps, one PR each, in this order:
B1, B2, B3, A, C, D. Each step ships on its own and leaves the configurator working.

## Why

The configurator's maths (`lib/mirror.ts`) is solid and tested, but the 3D
reads as a toy: flat-coloured boxes and balls, no soft shadows, painted
bevels and halos, a grey capsule beside the mirror. Visitors can't judge the
finish, can't tell whether they'd see themselves in it, can't bring their own
shape and can't use their own wall.

## Principles

- **The room is code; the mirror is real.** The room is built and textured
  in code (near-zero download). Real scanned materials are used only on the
  mirror (frame and glass), where they make a difference.
- **Pure maths in `lib/`, tested with Vitest.** This covers camera shots,
  visibility in the glass, outline validation and wall limits. Components
  only draw.
- **Phones get the same experience,** at a lower internal resolution when
  needed, never a different experience.
- **Reduced motion:** cut instead of fly, nothing auto-animates.
- **Every step gets a real-input browser test** (wheel, drag, clicks,
  keyboard; 1440 and 390; reduced motion) run locally and on the live site.

## B1. Room realism, in code (shipped)

- **Renderer:** Khronos PBR Neutral tone mapping, chosen over AgX because
  AgX greyed the cream and pastel walls and Neutral keeps base colours true.
  Soft shadow maps, a smaller normal bias, and `ContactShadows` drawn once
  per arrangement.
- **Procedural textures** (`lib/procTex.ts`, tested: seamless, deterministic):
  - lime plaster, tinted by the wall paint;
  - wood floor planks;
  - oak and walnut grain on furniture;
  - glazed bath tiles;
  - a polished checkerboard;
  - concrete.
  Each gets roughness and normal maps generated once and shared.
- **Furniture:**
  - `RoundedBox` soft goods: a cushioned sofa, bedding, benches, salon chairs;
  - a lathe-turned basin;
  - leafy plants;
  - silhouettes and placements unchanged.
- **Back LED:** a gradient band that follows the mirror's own outline
  (`lib/glow.ts`), additive on the wall. A `RectAreaLight` was tried and
  rejected: it lit a sharp rectangle that peeked out at an arch's corners.
  Strips and lamps are brighter than white, so the bloom pass (threshold
  1.6) only catches lights.
- **Bevel:** real chamfer geometry (`lib/bevel.ts`).
- **Backing and pane:** a backing board behind every mirror. A framed pane
  stops 3 mm inside the outline, so the frame's inner wall no longer cuts
  through it.
- **Quality tiers** (`lib/quality.ts`): `PerformanceMonitor` steps dpr,
  shadow map, reflector size and bloom down and up.
- **Budget:** about +60 KB gzip on the configurator only (postprocessing);
  no asset files.
- **Test:** `npm run e2e:studio`:
  - every room draws;
  - the LED brightens the wall, much more in the evening;
  - dragging moves the mirror, orbiting doesn't;
  - no console errors;
  - 1440 and 390.

## B2. Finish close-up with real materials

- **Trigger:** opening the "Frame and glass" or "Lighting" group, or
  picking any option inside them, moves the camera to the close-up. While
  zoomed, changing options crossfades in place and does not re-fly.
- **Return:** opening "Place", "Shape and size" or "Position", dragging the
  mirror, or the "Back to the room" button returns to the room view. The
  user's previous orbit is restored.
- **The shot:** a three-quarter side view of the mirror's top-right corner,
  close enough to show the frame profile (thin, regular and wide are
  visibly different), the 5 mm glass edge with its slight green tint, and
  the bevel catching light. Studio lighting comes from a small HDRI used
  only by the mirror's materials. Shot maths lives in `lib/closeup.ts`
  (position and target from the outline, size and thickness), with tests:
  the corner is always in frame and the camera is never inside the wall.
- **Camera move:** about 0.9 s with time-based easing (`approach`). Orbit
  is disabled while zoomed; a small swipe limit lets the visitor turn a
  little.
- **Real materials** (CC0, 1k, KTX2 compressed, about 1–2 MB total):
  - brushed brass (anisotropic)
  - oak and walnut veneer
  - black powder coat
  - glass edge
  - one small HDRI
  Each file and its licence is listed in `public/materials/LICENSES.md`.
- **Loading:** materials prefetch in the background once the room has
  rendered (`requestIdleCallback`). Until they arrive, the code materials
  are used and swapped in place when the files land. Nothing ever blocks
  on them.
- **After the close-up,** the mirror keeps the real materials in the room
  view too.
- **Tint comparison:** a fixed small object (a vase) sits in the
  reflection of the close-up, so clear, bronze and smoked read against the
  same thing.

## B3. HD export

- **Button:** "Download the image" in the quick bar.
- **Rendering:** an offscreen render at about 2.5 times the CSS size,
  capped at 3000 px on the long side. The shadow map goes to 4096,
  reflector resolution to 2048, and the bloom stays. Above the GPU's
  `maxRenderbufferSize` it renders in tiles (a camera view offset per
  tile), then stitches the tiles in a canvas.
- **Antialiasing:** 8 sub-pixel-jittered frames are averaged.
- **The image:** the render plus a cream strip at the bottom with the
  logo, the summary lines already shown in the panel (shape, size, frame,
  glass, LED) and the shareable link. A switch gives "Image only".
- **Output:** a JPEG at quality 0.92, named
  `interya-<shape>-<w>x<h>.jpg`. The view on screen doesn't flicker
  while exporting.
- **Tests:**
  - the tile maths in `lib/exportTiles.ts` has unit tests;
  - an e2e test clicks the button and checks that the downloaded file
    has the expected size and is not blank.

## A. Me in front of it

- **Height:** a slider from 100 to 200 cm, with presets Child 120,
  Adult 165 and Tall 185. The "figure" toggle becomes this panel.
- **The figure** stands in front of the mirror, about 1 m from the wall,
  with simple but correct proportions scaled to the height; eye height is
  0.936 × height.
- **"Eye view"** puts the camera at that person's eyes, looking at the
  mirror. What shows in the glass is then the truth.
- **`lib/visibility.ts`:** plane-mirror geometry. Given eye height, the
  distance to the wall and the mirror's top and bottom, it gives the
  visible body range: you see points between `2·bottom − eye` and
  `2·top − eye` in height, independent of distance for a vertical mirror.
  A leaning floor mirror is handled by reflecting about its tilted plane.
- **Result line:** a plain sentence such as "At 1.62 m you see yourself
  from head to waist" or "A 1.20 m child sees only the top of their head".
  It is tested against hand-computed cases.
- **Household:** up to 3 people, each with a result line.

## C. Your own design

- **Input:** upload an SVG or DXF (LWPOLYLINE, POLYLINE, LINE, ARC,
  CIRCLE, SPLINE flattened), or draw the shape with a finger or mouse on a
  canvas, smoothed and closed.
- **`lib/customOutline.ts`:** parse, flatten curves, take the single
  closed outer contour, resample to 96 points and scale to the chosen
  width.
- **Validation,** with a clear error message per failure:
  - not closed;
  - several pieces;
  - self-intersecting;
  - an inside radius smaller than the CNC bit (set to 3 mm, one constant);
  - outside the size limits.
- **The shape becomes `shape: "custom"`:** framed, measured, weight
  computed, close-up and export work.
- **In the link:** the outline is simplified to at most 48 points,
  quantised to millimetres and base64url-packed in a `p` query parameter,
  so links stay shareable without a server.
- **Files never leave the browser** in this step. Sending the original
  file with the request waits for the request inbox (#17, #20); this links
  to #23.
- **Tests:** fixtures for each validation error and round-trip tests for
  the link.

## D. Your wall size (typed in, no photos)

- **Input:** wall width (150–800 cm) and height (200–400 cm) fields in
  "The place". The defaults are today's 600 × 300.
- **`ROOM_SIZE` becomes part of the spec** (`ww`, `wh` in the link). Every
  limit (`heightRange`, `slideRange`, row width, qty) reads from it, and
  the room geometry scales the wall and moves the furniture so nothing
  clips.
- **Tests:** every limit is re-checked on a narrow 150 × 220 wall and a
  wide 800 × 400 one; `normalize` keeps any spec valid after a wall
  change.

## Out of scope

Photos of the wall and AR, a server render, prices.
