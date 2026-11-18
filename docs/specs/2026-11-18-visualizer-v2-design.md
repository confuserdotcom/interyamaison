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

## B2. Finish close-up with real materials (shipped)

- **Trigger:** opening "Frame and glass" or "Lighting", or picking anything
  inside them, flies the camera to the close-up. While zoomed, changing an
  option updates in place; the camera follows smoothly and does not fly again.
- **Return:** opening "Place", "Shape and size" or "Position", dragging the
  mirror, or the "Back to the room" button. The visitor's own orbit is
  restored exactly. Closing the last open zoom group also returns.
- **The shot** (`lib/closeup.ts`, tested): a three-quarter view of the top
  corner from the side, 50° round and 12° above, at least 0.55 m away and
  further on narrow screens. Against a side wall it takes the other corner,
  then a shallower angle (35°, 20°), then from below. Tests: the corner is
  in frame and the camera inside the room, for every shape, size, mount,
  position and row, at desktop and phone aspects.
- **Camera move:** 0.9 s eased (`CameraRig`); reduced motion jumps. The
  orbit is held off while zoomed (the camera carries `userData.held`, which
  the mirror drag also reads, so a tap on the glass cannot release it). The
  small swipe in the close-up was dropped: the shot is the point.
- **While zoomed:** measurement tags and the hint are hidden; the reflection
  renders at twice the room's resolution.
- **Real materials** (CC0, `public/materials/LICENSES.md`, rebuilt with
  `scripts/materials.sh`), 964 KB in all:
  - oak and walnut veneer scans (Poly Haven): colour, roughness, normal
  - brushed metal (ambientCG Metal009): roughness and normal under the
    brass colour from code
  - a photo-studio light (Poly Haven, 512 × 256 .hdr), used only by the
    frame and glass edge
  WebP instead of KTX2: no ~0.5 MB transcoder to ship, and the maps are
  small. Black powder coat and the green glass edge stay in code.
- **Frame UVs** (`lib/frameUV.ts`, tested): u runs along the moulding and v
  across it, so grain and brushing turn the corners with the frame. The
  frame outline uses 240 points so curves do not break into facets.
- **Loading:** fetched once a visit when the page is idle after the room
  has drawn; until then the plain colours show, and nothing waits.
- **After the close-up** the mirror keeps the real materials in the room.
- **Tint comparison:** a glazed vase on a stand placed where the close-up's
  glass reflects it, out of the camera's direct view (tested).

## B3. HD export (shipped)

- **Button:** "Download the image" in the panel, under the summary, with an
  "Image only" switch beside it. (The quick bar already wraps on phones,
  and the summary is what the image carries.)
- **Size** (`lib/exportSize.ts`, tested): 2.5 times the view on the page,
  at most 3000 px on the long side, never more than the graphics card can
  draw in one piece; after running out of memory it retries at 70 %, twice.
  Tiling was dropped: the LED glow is computed per picture, so tiles would
  show seams around every light.
- **Quality:** while the image is made, the view switches to export
  quality (shadow map 4096, reflection 2048, glow on), then back.
- **Antialiasing:** 8 frames, each nudged by a fraction of a pixel (Halton
  2, 3, centred), averaged, on top of 4x multisampling.
- **No flicker:** the canvas is resized without touching its CSS size,
  drawn, read and put back within one task, then the normal view is drawn
  before the browser shows anything (`components/studio/exportImage.ts`).
- **The image:** the render plus a cream strip with the logo, the summary
  (shape, size, frame, glass, LED) and the link. The link wraps after "?"
  or "&" instead of shrinking; text is never under 18 px; on narrow
  pictures the logo sits above the text.
- **Output:** JPEG at quality 0.92, named `interya-<shape>-<w>x<h>.jpg`.
- **Tests:** `scripts/e2e/export.mjs` clicks with the mouse at 1440 x 900
  and 390 x 844 and checks the name, the size, a real picture, the strip
  only when asked, and that the view on screen is unchanged after.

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

## C. Your own design (shipped)

- **Input:** "Votre dessin" in the shape list opens two ways in:
  - Upload an SVG: paths, with every command and arc, plus polygons,
    polylines, rectangles, circles, ellipses and lines. Transforms on the
    element and its groups are applied; definitions and hidden parts are
    skipped.
  - Upload a DXF: LWPOLYLINE and POLYLINE with bulges, LINE, ARC, CIRCLE,
    and SPLINE flattened with de Boor.
  - Or draw on a pad with a finger or the mouse. The stroke is evened
    out, smoothed and closed.

  Files are read in the browser and never sent.
- **`lib/customOutline.ts`:** loose lines and arcs are chained into loops,
  and the single outer loop is kept (loops inside it are left aside). It
  is simplified to at most 48 corners (Visvalingam), in whole millimetres
  at the chosen width, clockwise from the top like the other shapes.
- **Validation,** one plain message each: not closed, several pieces,
  crossing itself, an inside curve tighter than the 3 mm bit
  (`BIT_RADIUS_MM`) at any size, proportions that fit no size on this
  wall, an unreadable file, a file over 2 MB.
  - When the inside curves only fit the bit from a larger size, or the
    size limits need it, the width is moved and the note says why.
  - The inside radius at each inward corner is the largest round touching
    both neighbouring edges at their middles.
- **`shape: "custom"`** with `custom: { mm }` in the spec:
  - The height follows the width.
  - "Swap width and height" turns the design a quarter turn.
  - It is framed, measured, weighed, and works in the close-up, the eye
    view, the export and the request picture.
  - Drawn, it is a smooth curve through the gentle corners, while corners
    sharper than 40° stay sharp with straight edges.
  - It is kept when another shape is picked, so it can be picked again.
- **In the link:** `p`, the corners as signed 16-bit mm pairs in
  base64url, at most 256 characters, exact on the way back. A missing or
  broken `p` falls back to the usual shape.
- **Tests:**
  - Unit: fixtures for each error (also the files the browser test
    uploads), SVG and DXF parsing, chaining, the bit rule, link round
    trips, and the close-up on a custom design.
  - Browser: `scripts/e2e/custom.mjs` picks real files, draws with the
    mouse, and checks the slider, the turn, the link and the close-up at
    1440 × 900 and 390 × 844.

## D. Your wall size (typed in, no photos) (shipped)

- **Input:** "Your wall" in "The place": width (150–800 cm) and floor to
  ceiling (200–400 cm), typed in. What is typed stays as typed until the
  field is left or Enter is pressed, then it is held in range on 5 cm
  steps. The defaults are today's 600 × 300.
- **In the spec:** `wallW`, `wallH`, as `ww`, `wh` in the link, written
  only when they differ from 600 × 300 so older links stay the same.
  `sizeLimits`, `heightRange`, `slideRange`, the row width and the
  quantity all read them; the size sliders stop at what the wall takes.
  `normalize` keeps any spec valid after a wall change.
- **The room** (`components/studio/rooms.tsx`) is as wide and tall as the
  wall. Furniture laid out for 6 × 3 m goes through `Fit`:
  - pieces slide in from a side wall that came closer, by at most 60 cm
    near the mirror;
  - pieces against a side wall move with it, and are left out under 3 m,
    where the camera stands;
  - ceiling lights follow the ceiling;
  - anything still too wide or too tall is left out.

  The window and the curtains shrink to the wall. The orbit turns only as
  far as keeps the camera inside, and the close-up and the people beside
  the mirror stay inside too.
- **Tests:**
  - Unit: every limit on a narrow 150 × 220, a wide 800 × 400 and a
    150 × 200 wall, for every room, shape, mount, size, quantity and spot,
    plus the close-up on the three walls.
  - Browser: `scripts/e2e/wall-size.mjs` types into both fields with the
    keyboard at 1440 × 900 and 390 × 844, and draws every room on both
    walls.

## Out of scope

Photos of the wall and AR, a server render, prices.
