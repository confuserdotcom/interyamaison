# Testing audit

What each part of the system is checked by today, read from the source and measured on 2026-12-09 (CON-98). Every number here came from a command that was run; the command is next to it. Where something was not measured, this file says so.

Status words:
- **Verified**: a test exists, runs in CI on every pull request, and fails when the thing it guards breaks (checked by breaking it on purpose where marked "mutation-checked").
- **Not in CI**: a test exists but only runs when someone runs it by hand.
- **Weak**: a test exists but would not catch the likely failure.
- **Missing**: nothing checks it.
- **N/A**: does not apply to this system.

## Numbers

| What | Count | Command |
|---|---|---|
| Unit test files / tests | 115 files, 1152 pass, 4 pinned known bugs | `npm run check` (about 50 s) |
| Database test files / tests | 29 files, 205 pass (after the CON-101 fix) | `npm run test:db` (about 40 s, local Supabase) |
| Browser scripts | 62 files in `scripts/e2e/`, 29 `e2e:*` npm scripts | `ls scripts/e2e`, `package.json` |
| Browser scripts in CI | 13 on every pull request (6 without database, 8 `e2e:*` with database) | `.github/workflows/ci.yml` |
| Line coverage | **not measured**: no coverage tool is installed | — |

"Pinned known bug" means a test marked `it.fails` / `test.fails`: green while the bug is there, red once fixed. See `TESTING_STRATEGY.md`, "Known bugs".

## Money

| Area | Status | By what |
|---|---|---|
| `priceFor`, `priceLine`, `totals`: rules that hold for every input (whole dirhams, never negative, totals add up, deposit + balance = total, deposit a multiple of 10, browser price never kept) | Verified, mutation-checked | `lib/shop/pricing.property.test.ts`: 400 generated forged, stale and hostile lines per rule, fixed seed. 8 bugs injected by hand into pricing, promotions and order; all 8 caught |
| Promotions: never raise a price, no stacking, percent never zeroes a price | Verified, mutation-checked | same file, plus `lib/shop/promotions.test.ts` |
| Stored order matches the price shown | Verified | `e2e:shop` (server subtotal = page price), `e2e:price`, `e2e:prices` in CI |
| Checkout stores only what it priced | **Bug, pinned** (CON-99) | `lib/shop/order.integrity.test.ts`: the browser's `detail` is stored; an unknown variant is priced as the first one; an unknown finish is priced without its extra; an unknown zone is charged as Oujda, 0 DH |
| Quote, order, deposit, payment, invoice amounts in the database | Verified at the database | `tests/db/quotes`, `paylinks`, `invoices`, `convert` |
| Request to after-sales, one order followed through every money step | **Missing** as one test | each step is tested alone; no test follows one order's money from request to credit note |

## Who can do what

| Area | Status | By what |
|---|---|---|
| The matrix (`lib/admin/permissions/matrix.ts`) equals `role_caps` in the database, and the seed file | Verified | `tests/db/roles.test.ts`, `gen:caps -- --check` in `npm run check` |
| Every server action and admin route handler (PDF, export) calls `requireCan` / `requireSignedIn` first, or is listed as public with a reason | Verified, mutation-checked | `lib/auth/serverActions.test.ts` (TypeScript parser over `app/`). Checked by removing the gate from `setBlocked` and from the invoice export |
| Logged-out visitor sent away from `/admin` | Verified | `proxy.ts` matcher; `e2e:admin` (not in CI) |
| Row-level security per role, per table | Verified for the tables with a `tests/db` file | `rls.test.ts`, `roles.test.ts`, one file per area |
| Purchase prices hidden from staff and artisans | Verified (CON-101, fixed in #174) | `tests/db/access.test.ts`: staff and artisans get an error selecting `stock_moves.cost_c`; the manager reads it through `material_costs()` |
| What each role sees in the admin UI | Not in CI | `e2e:admin`, `e2e:invoices` (staff rights), `e2e:people` |

Measured on the local database: rows each role can read, for all 56 tables (owner, manager, staff, artisan, accountant, each at the second step). Read this way, three differences from the matrix are **by design**, and are written down here so nobody "fixes" them:
- Staff read `invoices`, `invoice_lines` and `invoice_settings` although `invoices.read` in the matrix is owner, manager and accountant. Staff issue the invoice from the order page (`issue_invoice` needs `payments.write`). `invoices.read` opens the invoice list and exports, not single invoices.
- Every signed-in role reads `automations` (the rules, no client data, no money).
- The artisan reads `deliveries.cod_c` and `fee_c`: the person delivering collects the cash.

## Public endpoints

| Endpoint | Protection | Test |
|---|---|---|
| Checkout `placeOrder`, `saveAbandoned`, contact `sendLead` | zod, honeypot, server pricing. **No rate limit** (CON-100) | `serverActions.test.ts` lists them as open, naming CON-100 |
| Quote request, uploads, studio save | zod, database rate limit (`take_rate_limit`) | `tests/db/requests`, `designs` |
| Client tracking link actions | the token, checked in the database | `tests/db/clientlinks`, `e2e:clientlink` (not in CI) |
| `/api/cmi/*` (card payment) | signature checked | `lib/payments/cmi.test.ts` |
| `/api/whatsapp` | `x-hub-signature-256` checked; verify token on GET | `lib/integrations/whatsapp.test.ts` |
| `/api/cron` | `CRON_SECRET` bearer | `lib/automations/run.test.ts` (`authorized`) |
| `/api/assistant`, `/api/vision` (paid AI) | zod, size caps, 40 and 15 per address per hour. **Weak**: the count lives in the memory of one server instance, so it resets on each cold start and is not shared between instances (noted on CON-100) | none |
| Storage buckets and their policies | **Not audited** in this pass | — |

## Client journey

| Area | Status | By what |
|---|---|---|
| Every page loads, both sizes | Verified | `pages.mjs` in CI |
| Keyboard, screen reader, both sizes | Verified | `keyboard.mjs`, `screen-reader.mjs` in CI |
| SEO | Verified | `seo.mjs` in CI |
| Shop, price, quote, studio request to admin inbox, saved design, promotions | Verified | 8 `e2e:*` in the CI "database e2e" job |
| fr and en | Partly | pages, SEO and some journeys run both; most journeys run one language per size |
| Studio 3D, lights, wall fill, wall size, motion | Not in CI | `e2e:studio`, `e2e:lights`, `e2e:wall`, `e2e:wall-size`, `e2e:motion` |
| Room set download budget | Verified | `scripts/rooms/budget.mjs` in `npm run check` |

## The admin

| Area | Status |
|---|---|
| Database rules for quotes, orders, production, deliveries, invoices, stock, purchases, visits, reminders, automations | Verified (`tests/db`, in CI) |
| Admin screens: `e2e:admin`, `invoices`, `production`, `deliveries`, `visits`, `paylinks`, `clientlink`, `stock`, `pro`, `people`, `export` | Not in CI: they exist and pass by hand, but nothing stops a pull request that breaks them |
| UI states (empty, loading, error, refused) | Partly, inside the scripts above; no list of which screens cover which states |

## Other kinds of test

| Kind | Status |
|---|---|
| Property tests | Verified for checkout money (no library, seeded generator) |
| Mutation tests | Done by hand for money and the action gate (results above); no tool, no schedule |
| Visual regression | Missing. Scripts take screenshots, but nothing compares them to a reference |
| Performance | Measured once by hand (`docs/quality/METRICS.md`); only the room budget is automatic |
| Load | Missing; N/A at today's traffic, except the rate limits above |
| Secrets in browser files | Verified (`check:secrets` in CI) |
| Dependency audit | Missing from CI |

## Reliability

- No test in `npm run check` or `test:db` needs the network or a real key.
- Database tests make their own users and rows with random tags, so they can run on a database that already holds data. They never clean up, so a local database grows (the measure above saw 14 822 `activity` rows).
- The browser scripts mostly poll with `wait(...)` and time out, but 39 of the 62 also sleep a fixed time (`sleep(400)` 34 times, `sleep(1500)` 22 times; 27 files sleep 1 s or more: `grep -rlE "sleep\([0-9]{4,}\)" scripts/e2e`). A fixed sleep is either too long (slow) or too short on a busy CI runner (flaky). Replace with `wait(condition)` when a script is touched.
- Flake rate is **not measured**: CI history was not read in this pass.
