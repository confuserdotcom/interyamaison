# Release gates

Checks that must be green. "Automatic" means CI runs it on every pull request (`.github/workflows/ci.yml`). "By hand" means the person opening the pull request runs it and pastes the result into the Linear handover comment.

## Before merging a pull request

| Gate | Command | How |
|---|---|---|
| Lint | `npm run lint` | automatic |
| Types | `npm run typecheck` | automatic |
| Unit tests | `npm run test` | automatic |
| Build | `npm run build` | automatic |
| SEO | `scripts/e2e/seo.mjs` | automatic |
| Every page loads, both sizes | `scripts/e2e/pages.mjs` at 1440×900 and 390×844 | automatic |
| Keyboard, both sizes | `scripts/e2e/keyboard.mjs` | automatic |
| Studio links, both sizes | `scripts/e2e/studio-link.mjs` | automatic |
| Screen reader, both sizes | `scripts/e2e/screen-reader.mjs` | automatic |
| Room budget | `node scripts/rooms/budget.mjs` (inside `npm run check`) | automatic |
| Database rules | `npm run test:db` | automatic: CI job "database e2e", against a local Supabase (CON-7) |
| Shop, price and quote journeys | `npm run e2e:shop`, `e2e:price`, `e2e:quotes` | automatic: CI job "database e2e" (CON-7). `e2e:shop` also checks that the subtotal the server stored equals the price the page showed; proven by a deliberately wrong price on PR #119, which failed the job. |
| The other e2e for what changed | see `../runbooks/testing.md`, "Which tests to run" | by hand |
| No secret in browser files | `npm run check:secrets` after a build | by hand |
| Preview checked | Vercel preview, phone and desktop, fr and en | by hand |
| Owner's review | — | the owner merges |

## Before a production deploy

The owner deploys by merging into `main`. Before that:

1. All the gates above are green on the pull request.
2. Any migration is already applied to the live database (see `../runbooks/db.md`).
3. Any new key is already set in Vercel Production.
4. Someone is available for the hour after, to watch Sentry and roll back if needed (`../runbooks/release.md`).

## Planned gates

These are tracked in Linear, project "Foundations":

- **More database e2e in CI.** `e2e:admin`, `e2e:requests`, `e2e:invoices` and the rest, added to the "database e2e" job once the first four stay stable.
- **Performance.** First measure Web Vitals for `/fr`, a product page and the studio for two weeks. Then fail a pull request that makes them worse beyond a tolerance set from those numbers.
