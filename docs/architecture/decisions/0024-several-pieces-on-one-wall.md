# 0024. Several pieces on one wall: the piece in hand, the others in `more=`

- Status: Accepted
- Date: 2026-12-16
- Decided by: the owner (yes to start CON-32, 2026-12-16, knowing it touches the cart)
- Linear: CON-32

## Context

Clients often buy a mirror with art or a neon for the same wall. The design document
(`lib/design/document.ts`, CON-17) already holds a list of items, but the studio, its address
and the cart knew only one piece. The address is the studio's source of truth: it is shared,
saved (ADR 0001) and copied into orders, so every address written so far must keep opening the
same piece (`lib/linkVersion.ts`).

## Decision

1. **The address.** The first item is the piece in hand, written exactly as every address always
   was. Each other piece follows as one repeated `more=` field: that piece's own address, without
   the room keys (`r c fl dc st ww wh`) it shares with the first. `more=` is optional and its
   absence means one piece, so the format version stays 1 (the rule in `lib/linkVersion.ts`). A
   `more=` that names no known piece is dropped; it can never change the room.
2. **What a wall holds** (amended below). Four pieces at most (each adds draw calls; `scripts/e2e/budget.mjs`),
   one mirror (or set of mirrors) and one wallpaper. `canHold` applies it to an address, a saved
   design and the studio alike; the first pieces win.
3. **No overlap.** `lib/placement.ts` `avoid` keeps a piece 5 cm (`PIECE_GAP`) clear of the
   others and on the wall: moved, resized or loaded, the piece in hand gives way to the nearest
   free spot. A new piece goes 20 cm (`ADD_GAP`) beside the others at its usual height, else
   the nearest free spot; with no room left, it is not added and the panel says so.
4. **Editing.** The piece in hand is edited exactly as before; the others are a list beside it.
   Picking one (list, keyboard, or a tap in the 3D view) swaps it into hand. The list keeps its
   order. Undo covers adding, removing and picking.
5. **Price and cart.** Every piece is priced on its own by `priceFor`, as the cart prices it.
   The panel shows each piece's price and their sum; ordering puts one cart line per piece.
   No pricing rule changes; the sum is the same addition the cart already makes.

## Amended 2026-12-17 (the owner's notes; CON-300, CON-301, CON-305)

- **A neon or a mirror may hang on a wood wall** (`mayStack`, `lib/placement.ts`): the atelier
  mounts both. It sits on the face of the wood (`WOOD_FACE`) and comes there by itself when both are
  added. Every other pair is still kept apart, a neon and a mirror on the same wood included.
- **Its light takes the colour of the wood** (`LANDS`, `components/studio/addedLight.ts`). An LED's
  glow is a layer added to the wall, tuned on pale paint; on dark slats it lay like fog. It is now
  multiplied by what it lands on: the wood, the dark gap between two slats, the wall seen through a
  screen. A new wood style needs its own line there.
- **A set can be taken apart** (`splitSet`, `lib/mirror.ts`): each mirror becomes a piece of its own,
  where it hung, at the same price. So a wall may hold several mirrors, `MAX_MIRRORS` (four) in all,
  sets included, and together they count as one of the four pieces. The 3D view never draws more than
  a set of four with three other pieces, which the old rule allowed already.
- An address that names two mirrors used to lose the second one; it now keeps both.

## Consequences

- Old links, saved designs and order snapshots open as before (golden tests unchanged).
- An order line still holds one piece's address (`config.query`), as before; the wall as a whole
  lives in the address and in a saved design, not in the order.
- The request form ("ask for a price", mirror only) still sends the mirror; the e-mail fallback
  carries the full address.
- A wall of several pieces makes a longer address (about 150 characters per extra piece).
