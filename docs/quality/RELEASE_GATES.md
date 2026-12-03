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
| Room budget | `node scripts/rooms/budget.mjs` (inside `npm run check`) | by hand; planned in CI |
| Database rules | `npm run test:db` | by hand when migrations or RLS change; planned in CI |
| The e2e for what changed | see `../runbooks/testing.md`, "Which tests to run" | by hand; the database ones are planned in CI |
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

- **Database e2e in CI.** Start a local Supabase in CI and run `test:db`, `e2e:shop`, `e2e:price`, `e2e:quotes`, then more. Needs the owner's yes, because CI gets slower.
- **Room budget in CI.** Make it fail the pull request, not only `npm run check`.
- **Performance.** First measure Web Vitals for `/fr`, a product page and the studio for two weeks. Then fail a pull request that makes them worse beyond a tolerance set from those numbers.
