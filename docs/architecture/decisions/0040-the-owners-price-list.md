# 0040. The owner's price list sets the rates

- Status: Accepted
- Date: 2026-12-30
- Decided by: the owner (the figures, and the answers marked "said")
- Linear: CON-167

## Context

Every price on the site was test data. On 2026-12-30 the owner gave the real list for mirrors and wood.

## Decision

All prices in DH, tax included. They live in `lib/shop/rates.ts`, are worked out by `lib/shop/pricing.ts` (walls: `wallPrice.ts`) and can be changed in Admin › Prix.

| Piece | Price |
|---|---|
| Mirror | 500 per m², 650 with LED, whatever its shape; counted as 1 m² at least (said) |
| Clad wall, 280 cm high, fitting included | 1,350 up to 150 cm wide; wider: 1,000 of boards per full 150 cm + 450 of work (said) |
| LED on a clad wall | 200, wherever and however many the strips |
| Niche 100 × 30 × 30 cm | 400, its LED 200 whatever the size |
| Glass for a niche | 500 up to 1 m, 700 over 1 m "even by 1 cm", 1,200 over 2 m (said) |
| Drawer 100 × 22 × 30 cm | 800 |

Frames are a thin plastic strip in gold, silver or black. The strip follows the glass: no wooden frame, no panel of another shape, no raised glass, no double line.

**Not made, so not offered (the owner, 2026-12-30):** anti-fog; doors of any kind; soft-close runners and push openings. A design already ordered still shows them to the atelier; an old studio link opens on the same mirror or wall without them (`offPatch` in `lib/shop/options.ts`, `GONE` in `lib/boiserie/rules.ts`). "Barreau" is a dark wood colour.

**Our own reading, to confirm:**

- the strip comes with the mirror (0 DH);
- a niche of another size is priced by its front, never under 200; a drawer wider than 1 m by its width;
- a wall higher than 280 cm takes boards in proportion;
- 10 % off a clad wall ordered with at least two other pieces, so a set costs less than its parts (the owner agreed, "but it needs to make some profit"): never more than 300 DH, so at least 150 of the 450 of work on the wall is kept.

What the list does not cover stays "on quote": shelves, mouldings, marble-look panels, other furniture, dividers, a mirror's stand.

## Consequences

- The rates have new names (`mirror.m2`, `mirror.stripM`, `wood.wall…`), so test rates saved in a database are ignored instead of being mixed with the real ones.
- A made-to-measure mirror or wall has one price, not a range.
- The code and the live catalogue must change together: products keep their own prices in the database (`scripts/catalogue/prices-sql.mjs`).
- Wallpaper is hidden (`HIDDEN_CATEGORIES`, `lib/shop/catalog.ts`), not deleted.
