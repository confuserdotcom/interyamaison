# 0010. A frame with its own outline: two optional link fields, and the size is the whole piece

- Status: Accepted. The panel prices are provisional (see below).
- Date: 2026-12-09
- Decided by: the owner approved the frame prices on 2026-12-09 ("as long as I can edit them later, then yes"); the link and storage design below is this ADR's
- Linear: CON-71 (later: CON-84)

## Context

Until now a mirror's frame always followed the glass: the frame ring is drawn a few centimetres outside the glass outline (`components/studio/MirrorModel.tsx`), and `width`/`height` in `MirrorSpec` (`lib/mirror.ts`) are the glass size. The owner wants the frame's outline chosen apart from the glass: a round mirror in a square frame, an arch in a rectangle, with a solid panel between glass and frame.

A mirror travels as a link (`toQuery`/`fromQuery`, versioned since CON-16, `lib/linkVersion.ts`). Saved designs (`lib/design/document.ts`) and orders (`lib/shop/order.ts`, `config.query`, at most 600 characters) are both kept as that link or read through it. So whatever the link says is what a saved design and an order say. A wrong format would break links already sent to clients.

All placement code (where a mirror fits on the wall, a set of mirrors, the floor stand, the size limits) works on `width` and `height`.

## Options

1. **Two optional fields, and `w`/`h` are the whole piece when a frame outline is set.** `fo` names the frame outline, `pm` the panel margin in cm. Without `fo` (every link written before), `w`/`h` are the glass, as today. With `fo`, `w`/`h` are the frame's outside (the panel), and the glass is fitted inside it at `pm` from the edge. Good: old links read exactly as before; all placement code keeps working unchanged, because `w`/`h` are always what hangs on the wall; no version bump. Bad: `w`/`h` mean two things, depending on `fo`.
2. **Two optional fields, `w`/`h` stay the glass, the outside is derived.** Good: one meaning for `w`/`h`. Bad: every placement function (set layout, wall fit, height range, floor stand) would have to learn a second size; a frame outline could make a piece that does not fit on the wall after the fact.
3. **Raise `LINK_VERSION` to 2 and write a new layout.** Good: explicit. Bad: nothing in the old fields changes meaning for old links, so the upgrade step would do nothing; it costs a version for no reader.

## Decision

Option 1. `fo` (`rect`, `square`, `rounded`, `round`, `oval`, `arch`, `hex`, `oct`, `sun`, `organic`) and `pm` (5 to 40 cm, step 5, default 10) are written to the link only when the frame has its own outline. With a frame outline, `w`/`h` are the outside of the panel and the glass is the largest copy of the chosen glass shape that fits inside the panel at `pm` from its edge (`frameFit` in `lib/mirror.ts`). Without a frame (`f=none`) there is no panel: `fo` is dropped.

`LINK_VERSION` stays 1: the fields are additive and optional, and their absence means exactly the old behaviour, so no upgrade step is needed. The rule written in `lib/linkVersion.ts` now says so: raise the version when an existing field changes meaning or goes away, not when an optional one is added. The golden link test keeps its snapshot unchanged and checks the new fields are at their defaults for every old link.

Saved designs store the same two fields (the document schema gains them as optional, so a design saved before opens unchanged). Orders keep the link, so they carry them with no change.

### Prices (owner-approved, provisional)

Priced by `priceFor` as always (`mirrorEstimate`, `lib/shop/pricing.ts`):

- glass: the fitted glass area, as today
- panel: (panel area minus glass area) × `mirror.panelM2[finish]` × (1 + `mirror.outlineExtra[outline]`)
- frame edge: the panel's outer length × `mirror.frameM[finish]` × the thickness factor
- LED behind: along the panel's outer edge; LED in front: along the glass

Starting values: panel 650 DH/m² black, 850 oak, 950 walnut, 1100 brass; outline surcharge 0 for rectangle, square and rounded rectangle, 5 % round, 8 % oval, hexagon and octagon, 10 % arch, 20 % organic, 35 % sun. They come from the market comparison on CON-71. The owner approved them on condition that each can be changed later: every one is a row in the price editor (`lib/shop/rateEdit.ts`, Admin > Boutique > Prix) and lives in `shop_settings.data.rates`, merged over the defaults, so no database migration is needed and the owner can change them at any time.

## Consequences

- Old links, saved designs and orders open exactly as before (golden test).
- A frame outline can never make a piece that does not fit: its outside is held to the same wall limits as a mirror, and the panel margin shrinks so the glass is always at least 20 cm wide.
- Code that reads `width`/`height` as the glass size must ask `glassSize(spec)` instead; the price, the weight and the workshop summary do.
- CON-84 (spacers, raised glass, double line) adds its own optional fields the same way: ADR 0011.
- To undo: stop offering a frame outline in the studio. Links that carry `fo` would still need reading, so `frameFit` would stay.
