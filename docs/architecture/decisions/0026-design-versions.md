# 0026. Saved designs keep every version, and a request points at the one it was sent with

- Status: Accepted
- Date: 2026-12-17
- Decided by: the owner (audit decision 7, 2026-12-15; yes to finish the project, 2026-12-17)
- Linear: CON-215, CON-21

## Context

`designs` held only the latest document: "Save again" (ADR 0001, CON-60) overwrote the one before.
A price could be asked for a mirror only, with its address; a neon, a wood wall or a wall of several
pieces could not be sent. A request that pointed at a saved design would have changed under the
atelier's eyes each time the client saved again.

## Decision

1. **`design_versions`** (design, number, document, date). A trigger on `designs` writes a version at
   each save, so no way of saving can forget it. Saving the same thing again adds nothing.
   `designs.document` stays the latest, the one the link opens. Designs saved before start at version 1
   with what they held.
2. **A version never changes.** There is no write policy, and a trigger refuses updates even to the
   service key. Versions go only with their design, when a client's data is erased.
3. **The team reads them; the private link does not.** The link is made to be shared, and the people it
   is sent to must not see what the client tried before. Clients have no accounts, so there is no other
   way to tell the owner of a design from a guest.
4. **A request points at a version** (`requests.design_id`, `design_version`). `submit_request` links the
   saved design when the client's link still shows exactly what is sent, else it saves the design first.
   Erasing a design leaves the request.
5. **Every kind of piece can be asked for**, alone or several on a wall. `requests.design` still holds the
   first mirror, for what already reads it (stock, production steps, dashboard).
6. **A quote from it has one line per piece**, with its words and sizes and no price: the team sets
   prices. Each line keeps the design (ADR 0025), so the limit on `quote_lines.design` goes from 8 to 64 KB.

## Consequences

- Each save can add up to 64 KB. The limits of ADR 0001 hold (30 saves an hour per visitor, 2 000 for the site).
- Migration `20261229000002_design_versions.sql`. It only adds and loosens: the site as it was keeps
  working on it, so it is applied before the code.
