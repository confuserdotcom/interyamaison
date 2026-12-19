# Release gates

Checks that must be green. "Automatic" means CI runs it on every pull request (`.github/workflows/ci.yml`). "By hand" means the person opening the pull request runs it and pastes the result into the Linear handover comment.

## Before merging a pull request

| Gate | Command | How |
|---|---|---|
| Local gate, all of it | `npm run check`: lint, types, unit tests, admin capabilities (`gen:caps -- --check`), admin colour tokens (`check:tokens`), Astryx theme `--check`, room budget, room manifest points at files that exist (`check-manifest.mjs`) | automatic: CI runs `npm run check` itself, so CI and a laptop run the same list (CON-49). The manifest check makes 75 HEAD requests to the room-sets bucket when the base is remote (CON-56) |
| Build | `npm run build` | automatic |
| No secret in browser files | `npm run check:secrets` after a build | automatic (CI has no real keys, so there it checks names and the photo scripts; run it by hand after a local build to check real key values) |
| SEO | `scripts/e2e/seo.mjs` | automatic |
| Every page loads, both sizes | `scripts/e2e/pages.mjs` at 1440×900 and 390×844 | automatic |
| Keyboard, both sizes | `scripts/e2e/keyboard.mjs` | automatic |
| Studio links, both sizes | `scripts/e2e/studio-link.mjs` | automatic |
| Screen reader, both sizes | `scripts/e2e/screen-reader.mjs` | automatic |
| Database rules | `npm run test:db` | automatic: CI job "database e2e", against a local Supabase (CON-7) |
| Every server action and admin route gated | `lib/auth/serverActions.test.ts`, inside `npm run check` | automatic. A new action without `requireCan` / `requireSignedIn` first fails, unless it is listed as public with its reason (CON-98) |
| Checkout money rules for every input | `lib/shop/pricing.property.test.ts`, inside `npm run check` | automatic (CON-98) |
| Known bugs stay pinned | `it.fails` / `test.fails` tests named after their issue | automatic. Fixing the bug turns its pinned test red: switch it to `it` in the same pull request. See `TESTING_STRATEGY.md`, "Known bugs" |
| Shop, price and quote journeys | `npm run e2e:shop`, `e2e:price`, `e2e:quotes` | automatic: CI job "database e2e" (CON-7). `e2e:shop` also checks that the subtotal the server stored equals the price the page showed; proven by a deliberately wrong price on PR #119, which failed the job. |
| Studio request to admin inbox, both sizes | `npm run e2e:requests` | automatic: CI job "database e2e" (CON-44). Fails when a studio button it uses is renamed or moved. |
| The other e2e for what changed | see `../runbooks/testing.md`, "Which tests to run" | by hand |
| Preview checked, when the owner must see it | Vercel preview of `preview/con-<n>` (`../runbooks/release.md`, step 6), phone and desktop, fr and en | by hand. Previews are no longer built for every branch (CON-257) |
| 3D studio cost: every room at every quality step within its draw-call and triangle budget | `npm run e2e:budget` | automatic on a pull request that changes what the studio draws (a file the studio imports, a room set, its tools or the dependencies, found by `scripts/e2e/studio-touched.mjs`); other pull requests skip it, the nightly run covers main (CON-190). A failure names the room, the tier and the count. About 7.5 minutes in CI (the limit is 10). |
| Owner's review | — | the owner merges |

## Every night, on `main`

| Gate | Command | How |
|---|---|---|
| Every browser script, both sizes, including the admin and studio ones the pull request job skips | `node scripts/e2e/nightly.mjs` (all `e2e:*`), then `npm run test:analytics` | automatic: `.github/workflows/nightly.yml` at 02:17 UTC, local Supabase, no secrets (CON-102). A red night is fixed before new admin work merges. |

## Before a production deploy

The owner deploys by merging into `main`. Before that:

1. All the gates above are green on the pull request.
2. Any migration is already applied to the live database (see `../runbooks/db.md`).
3. Any new key is already set in Vercel Production.
4. Someone is available for the hour after, to watch Sentry and roll back if needed (`../runbooks/release.md`).

## Planned gates

These are tracked in Linear, project "Foundations":

- **More database e2e in CI.** `e2e:admin`, `e2e:invoices` and the rest, added to the "database e2e" job once the first four stay stable.
- **Performance.** First measure Web Vitals for `/fr`, a product page and the studio for two weeks. Then fail a pull request that makes them worse beyond a tolerance set from those numbers.
