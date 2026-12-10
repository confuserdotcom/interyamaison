# 0011. Frame extras: an open frame on spacers, raised glass, a double line

- Status: Accepted. The prices are provisional (see below).
- Date: 2026-12-09
- Decided by: the owner approved the prices on 2026-12-09, on the same condition as ADR 0010 (each one editable later in the price editor); the link and the workshop rules below are this ADR's
- Linear: CON-84 (follows CON-71, ADR 0010)

## Context

ADR 0010 gave a frame its own outline, with a solid panel between the frame and the glass. The owner wants three more ways to build that frame, all seen in the market comparison on CON-71:

- **open**: no panel; the glass is held off the frame by small spacers and the wall shows between
- **raised glass**: the glass sits on a riser, standing proud of the panel
- **double line**: a second, thinner moulding beside the first

## Decision

Three optional link fields, added the same way as `fo` and `pm` (ADR 0010): written only when they differ from the plain frame, so every link written before reads exactly as before and `LINK_VERSION` stays 1.

| Field | Link | Default (absent) |
|---|---|---|
| `fill` | `ff=open` | `panel` |
| `raised` | `gr=1` | false |
| `double` | `fd=1` | false |

Saved designs store them as optional fields too; orders keep the link. The golden link test strips them and checks their defaults.

### Workshop rules (`extrasOf` in `lib/mirror.ts`)

- An open frame needs a panel shape to be open: a frame that follows the glass has nothing between, so `fill` falls back to `panel`.
- Raised glass needs a solid panel to stand on: an open frame or no panel drops it.
- A double line needs a frame. With a panel it runs just inside the frame, on the panel; on a frame that hugs the glass it runs just outside.
- Spacers: one every 30 cm of the glass's edge, at least 4 (`SPACERS`, `spacerCount`). A 70 cm round glass takes 8.

These are assumptions to check with the workshop; changing one changes only `extrasOf` or `SPACERS` and their tests.

### Prices (owner-approved, provisional)

Priced by `priceFor` as always (`mirrorEstimate`, `lib/shop/pricing.ts`):

- open frame: no panel line; spacers × `mirror.spacer` (40 DH each)
- raised glass: the glass line × `mirror.raisedPct` (+10 %)
- double line: the frame line × `mirror.doubleLinePct` (+60 %)
- light: unchanged, `ledBase` and `ledM`

Each is a row in the price editor (`lib/shop/rateEdit.ts`) and lives in `shop_settings.data.rates`, merged over the defaults: no database migration.

### Stock

The bill of materials doubles the frame moulding for a double line. Spacers have no stock kind yet; adding one is a database change and is left for when the workshop tracks them.

## Consequences

- Old links, designs and orders open unchanged (golden test).
- The workshop summary names each extra ("open frame at 10 cm, 8 spacers", "raised glass", "double line"); the request page draws an open frame as a ring.
- To undo: stop offering the controls; links carrying `ff`, `gr`, `fd` would still need reading.
