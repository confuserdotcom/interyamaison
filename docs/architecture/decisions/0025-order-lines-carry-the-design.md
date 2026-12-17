# 0025. An order line carries the whole design, next to the address it is priced from

- Status: Accepted
- Date: 2026-12-17
- Decided by: the owner (yes to finish the project "Design persistence and configurator", 2026-12-17)
- Linear: CON-20

## Context

A studio piece was ordered with its own address only (`config.query`): the room, the wall, the place
and the other pieces (ADR 0024) were lost, so the atelier could not see what the client designed.
A catalogue piece placed in the studio kept nothing at all. ADR 0001 already asked for a frozen copy.

## Decision

1. Each line made in the studio has an optional `design`: the design document (`lib/design/document.ts`),
   the whole wall with the ordered piece first. It lives inside `shop_orders.lines`; no new column.
   The document has its own version (`v`).
2. **It is never priced from.** `priceLine` still prices `config.query`, or the catalogue variant.
   The server keeps a design only when its first piece is the one it priced (`designMatches`, or the
   same variant and finish for a catalogue piece).
3. **It never refuses an order.** A design that is broken, too long (20 000 characters) or of another
   piece is left out, and the order goes through as before.
4. `convert_shop_order` copies it onto the atelier item (`order_items.design.design`).
5. `studioQuery` (`lib/design/orderLine.ts`) is the one way to open what was ordered: the design when
   there is one, else the piece's address. The web order, the atelier order, quotes and the e-mail use it.

## Consequences

- Orders from before open as they did.
- A wall of four pieces is written on four lines, each with its own piece first: a few KB per order.
- Migration `20261229000001_order_line_design.sql`. Until it runs, web orders show the design and
  atelier orders made from them show the piece alone.
- To undo: stop writing `design`; nothing else reads it.
