# Quality model

What "good" means for Interya, and the full definition of done. When two goals conflict, the order in `../../AGENTS.md` ("When goals conflict") decides.

## Dimensions

| Dimension | What it means here | How we check it |
|---|---|---|
| Correctness | It does what the issue says, and stays correct for the edge cases. | Unit tests (Vitest), e2e tests |
| Money | The price shown, charged, invoiced and refunded is the same everywhere, and comes from the server. | `priceFor` is the only price function; `e2e:price`; the server re-prices in `placeOrder` |
| Data safety | Nothing real is lost or overwritten; changes can be undone. | Migrations reviewed; no remote database change without the owner; backups on live |
| Security | People see and change only what they should; no secret reaches the browser. | Row-level security on every table plus `npm run test:db`; `npm run check:secrets`; manager logins need the authenticator |
| Client journey | A client can find, design, buy, pay and follow their piece on a phone. | e2e at 390×844 and 1440×900; preview check by hand |
| Accessibility | Keyboard, screen reader, touch targets of 44 px or more on phone, reduced motion respected. | `keyboard`, `screen-reader`, `e2e:motion` |
| Performance | Pages load fast on a mid-range phone; the 3D studio stays smooth. | Room budget in `npm run check`; Lighthouse runs in `../perf/`; `METRICS.md` |
| Visual quality | Pieces and rooms look true to the real thing. | Studio checked by eye per room and style; export pictures |
| Reliability | When something fails, the client still has a way forward. | Fallbacks: flat view when 3D fails; e-mail when the database is missing; WhatsApp when AI is off |
| Operability | The atelier can run without a developer; anyone can pick up the code. | Runbooks; `STATUS.md`; Linear handover comments; Sentry |
| Languages | Every text exists in fr and en. | Review; `pages` e2e in both languages |

## Definition of done

A task is done when all of these are true:

1. It does what the Linear issue's "Done looks like" says, and its acceptance checks pass.
2. Inputs are typed and checked (zod) at every boundary: forms, server actions, API routes, database reads of JSON.
3. Prices come from `priceFor` and the server; nothing computes a price on its own.
4. Tests sit at the right level:
   - unit tests for pure logic, written first
   - `tests/db/` for row-level security
   - e2e for journeys
5. It has been checked on a phone size (390×844) and a desktop size (1440×900), in fr and en.
6. It is accessible:
   - keyboard
   - screen reader names
   - 44 px touch targets
   - reduced motion
7. No budget got worse:
   - room sets
   - page weight
   - see `METRICS.md`
8. A new table has row-level security and a test.
9. The docs it changes are updated in the same pull request. A decision that is hard to undo has an ADR.
10. Every gate in `RELEASE_GATES.md` is green.
11. The pull request names the Linear issue, and the issue carries the handover comment.
