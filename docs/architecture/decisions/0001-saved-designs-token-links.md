# 0001. Saved designs: a versioned document reached by a private link, no client accounts

- Status: Accepted (owner, 2026-12-03)
- Date: 2026-12-03
- Decided by: the owner (pending)
- Linear: project "Design persistence and configurator"

## Context

- The studio keeps everything in the page address (`components/studio/useStudioState.ts`). Nothing is saved.
- A client cannot come back to a design except through a link they kept themselves.
- When a studio piece is ordered, only its page address is kept, capped at 600 characters (`lib/shop/order.ts`). The room, style and placement are not always in it. The address format has no version, so changing it later could break old orders and old links.
- The studio holds one piece. Several pieces, and later a room designer, need a document that can hold a list of items.
- Clients have no accounts today. They follow orders and pay through private token links (`suivi/<token>`, `payer/<token>`), and that works.

## Options

1. **A design document, saved in a `designs` table and reached by a private token link.** Versioned JSON: room, style, décor, wall, and items (each a piece spec with its placement). The page address stays as a way to share and load it, and old addresses still load.
   - Good: same model as the order and payment links the atelier already uses; no passwords; works for WhatsApp sharing.
   - Bad: anyone holding the link can open it; a lost link is a lost design, unless the atelier has it on a request or order.
2. **Client accounts** (e-mail login), with designs saved to the account.
   - Good: "my designs" across devices.
   - Bad: a login screen between the client and the quote; password resets; more personal data to protect; nothing else in the site needs it yet.
3. **Keep the address only**, and add a version field.
   - Good: smallest change.
   - Bad: no saving, no multiple items, still capped in orders.

## Decision

Option 1, if the owner agrees. Accounts can be added later on top of it: an account would simply own design tokens.

## Consequences

- New table `designs`, with row-level security: nobody can list designs; the server reads one by its token. A test in `tests/db/` proves it.
- The config schema gets a version number. Every older address keeps loading (unit tests with real old links).
- `shop_orders` and quotes store a frozen copy of the design, not only the address.
- The studio reads and writes the document instead of parsing the address directly.
- To undo: the address still works on its own; the table can be left unused.

## Addendum (CON-60): "Save again" keeps the link

- Opening a link hops through the browser, which notes `{token, address}` in session storage
  (this tab only). The token never goes in the studio address.
- Local storage lists the tokens this browser saved (newest 20). "Save again" saves over a link
  (`update_design`) only when it is on that list and the studio still shows the design the link
  was opened on. A link someone else sent you opens fine, but saving it makes a new link.
- If the design behind the link is gone, the studio makes a new link instead of failing.
- With storage blocked (some private modes), every save makes a new link, as before.
- Code: `lib/design/mine.ts` (tested), `components/studio/SaveDesign.tsx`, `app/actions/design.ts`.

## Addendum (CON-61): the document keeps where the design started

- `DesignDocument` has an optional `context: { from?, upload? }`: the catalogue product the studio
  was opened from (`from=`, its slug) and the client's picture stored on the server (`upload=`).
  The studio puts both in the document, so a saved design opens with its product (and its
  catalogue price) and its picture, as the address did before.
- Added inside version 1, without raising `DOC_VERSION`. A document saved before has no
  `context` and opens as before. A reader that does not know the field drops it (zod strips
  unknown keys). Raise the version only for a change an older reader would misread.
- Both values are checked on the way in, as any address value: `from` must be a slug, `upload`
  must be in the site's public storage. Anything else is dropped.
- A picture kept only in the browser (`img=session`) still never travels; the studio still says so.
- Code: `lib/design/document.ts` (`withContext`, tests in `document.test.ts`),
  `components/studio/useStudioState.ts`.
