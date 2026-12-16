# 0023. The studio's download is a many-light photo, made in the customer's browser

- Status: Accepted
- Date: 2026-12-16
- Decided by: the owner (everything runs in the customer's browser; yes to building this option first)
- Linear: CON-245 (follows CON-28)

## Context

The downloaded picture had no real shadows, so things looked like they float. A path tracer was
built and measured (CON-28): 68 s on an NVIDIA RTX 4000, 7 min 41 s on an Intel UHD chip, with the
page frozen. The owner ruled out rendering on any other machine.

## Options

1. **Keep the plain export.** Good: 1 to 4 s. Bad: no real shadows.
2. **A path tracer, ours or a library's, on WebGL or WebGPU.** Good: the truest light. Bad: the one
   measured was far too slow; a faster one of our own is a large build, with a second version for
   browsers without WebGPU.
3. **Many lights.** Draw the normal view 48 to 192 times, each lit by one shadow-casting light in
   another place, and average the drawings. Good: real soft shadows with the studio's own materials,
   no new dependency, no new shader for the room, short steps so the page stays usable. Bad: light
   bouncing between things is only approximate.

## Decision

Option 3 (`components/studio/lightPhoto.ts`, `lib/photoLights.ts`).

- The light is the live view's own (sun, fill, ambient, the glow of the environment), only moved about.
- Shine is added apart: the view drawn glossy minus the view drawn matt. Otherwise each light would
  leave its own highlight on varnish and glaze.
- The glass shows its reflection unlit. The live glass is a lit material, and with one light at a
  time its reflection came out black.
- Four trial drawings decide how many lights fit in about 6 s. Over 250 ms a drawing, on any error,
  or if the view changes size or gains furniture meanwhile, the plain export runs instead.
- While it is made, the 3D view stays on the design that was asked for (`Studio.tsx`, `held`).

## Consequences

- A new room or piece needs nothing special, but its surfaces must face outwards: an inside-out one
  shadows itself and comes out black (the bathroom basin did).
- Painted-on shadows must be recognisable, to be left out of the photo: a name ending in `-shadow`,
  or a multiply blend.
- A path tracer is worth another look only if this picture is not real enough.
