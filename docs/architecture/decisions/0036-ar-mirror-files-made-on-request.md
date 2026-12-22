# 0036. "Voir sur mon mur": the AR mirror files are made on request from the studio's own geometry

- Status: Accepted
- Date: 2026-12-22
- Decided by: the developer session on CON-386 (no new dependency, no price, no data)
- Linear: CON-386

## Context

A mirror's product page should open the chosen mirror, at its real size, on the client's wall through the phone's camera. Our clients are mostly on mid-range Samsung Galaxy A phones, some on iPhones.

- Android opens Google's **Scene Viewer** from an intent link; it needs a **GLB on an https address** it can fetch (a `blob:` address does not work).
- An iPhone opens **AR Quick Look** from `<a rel="ar">`; it needs a **USDZ**.
- There are **no 3D model files** of our mirrors. The studio draws every mirror from its measures (`components/studio/MirrorModel.tsx`, `lib/mirror.ts`): any size, frame, outline and finish. Hand-made models would cover a few sizes and drift from what is sold.

## Options

1. **Hand-made or offline-baked GLB/USDZ per product and size**, in storage. Matches nothing the client picks beyond the listed sizes; every new product or finish needs a new bake; adds storage egress (CON-259).
2. **Made in the browser on tap** with three's `GLTFExporter`/`USDZExporter`. Works for Quick Look (blob address) but not for Scene Viewer, which must fetch a URL. Also loads three on the product page.
3. **Made on request by a route, from the same geometry as the studio** (chosen). `/ar/mirror.glb?<studio link>` and `/ar/mirror.usdz?<studio link>`.

## Decision

Option 3.

- `lib/mirrorParts.ts` builds a mirror's solid parts (frame, panel, spacers, double line, glass, bevel, riser, front LED strip) as three.js geometry with no React; the studio's looks and measures moved there, so the studio and the file read the same numbers.
- `lib/ar/glb.ts` and `lib/ar/usdz.ts` write the two files by hand: three's exporters need a browser canvas and `FileReader`. The USDZ is one USDA layer plus JPEG scans in an uncompressed zip (three's bundled `fflate`), every file 64-byte aligned, anchored to a vertical plane (`preliminary:planeAnchoring:alignment`), or to the floor for a floor mirror.
- `app/ar/[file]/route.ts` reads the mirror with `fromQuery` (which clamps every value), wears the studio's wood and brass scans (`public/materials/*.webp`, turned into JPEG by `sharp`, already a dependency), and answers with `Cache-Control: public, max-age=31536000, immutable`. The address names the whole mirror plus `AR_VERSION` (`lib/ar/open.ts`): bump it whenever what a file holds changes.
- `components/shop/ArButton.tsx` shows "Voir sur mon mur" only where a phone can open AR (`lib/ar/open.ts` `arWay`). Nothing loads before the tap. A computer shows nothing. An Android phone without Google's AR services comes back to the page (the intent's fallback) and is told AR could not open.

## Consequences

- Every size, finish and custom size the buy box offers opens in AR, with no file to make or store.
- A file is 0.2 to 0.9 MB (GLB about 0.17 to 0.45 MB with scans; USDZ larger, as USDA is text) and takes a few milliseconds to make; after the first request the CDN answers.
- No new dependency. `next.config.ts` traces the scans into the route.
- What a file does not show: the back-lit LED's glow on the wall, steam, the pendulum swing, the studio's own light. The phone lights the mirror from the room it sees.
- Real-device checks (Galaxy A with Scene Viewer, iPhone with Quick Look) cannot be done from a laptop. Until they pass, the button ships **off**.

## Switching the button on

The button shows only when the build has `NEXT_PUBLIC_AR_WALL=on` (`lib/ar/open.ts` `arWallOn`; anything else, or nothing, is off). The `/ar/` files answer either way, so the check below can be done on production or a preview before the flag is set.

The check, on a Galaxy A (Chrome, then Samsung Internet) and on an iPhone (Safari):

1. Open the file for the 80 × 80 cm round brass mirror directly:
   - Android: `intent://arvr.google.com/scene-viewer/1.2?file=https%3A%2F%2F<host>%2Far%2Fmirror.glb%3Fs%3Dround%26w%3D80%26h%3D80%26f%3Dbrass%26v%3D1&mode=ar_preferred&resizable=false&enable_vertical_placement=true#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;end;` (paste it in a page as a link, or set the flag on a preview and tap the button).
   - iPhone: `https://<host>/ar/mirror.usdz?s=round&w=80&h=80&f=brass&v=1#allowsContentScaling=0`.
2. Point the phone at a wall: the mirror must stick **flat on the wall**, face out, upright, not lying on it or behind it.
3. Hold a tape measure against the wall next to it: the glass must be **80 cm across**, within 2 cm.
4. Repeat with the oak organic mirror (`s=organic&w=80&h=120&f=oak`): the frame reads as wood, the glass reflects the room.
5. Repeat with the floor mirror (`r=bedroom&s=wavy&w=70&h=170&m=floor&f=oak`, without `enable_vertical_placement` on Android): it stands on the floor, 170 cm tall, leaning back.

If all pass on both phones: set `NEXT_PUBLIC_AR_WALL=on` in Vercel (production) and redeploy. If one fails: fix `lib/ar/`, bump `AR_VERSION`, check again.
