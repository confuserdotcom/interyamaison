# Testing strategy

Where a test goes, what it must prove, and when it runs. The current state, measured, is in `TESTING_AUDIT.md`; the gates a pull request must pass are in `RELEASE_GATES.md`; the commands are in `../runbooks/testing.md`.

The aim is not a high test count. It is that the things that would hurt the atelier most (a wrong price, a client's data read by the wrong person, a broken checkout) cannot reach production without a red check.

## What to protect, in order

The same order as `AGENTS.md`, "When goals conflict":

1. **Data safety.** Row-level security, the second login step, no client data across roles.
2. **Money.** Every amount priced by the server (`priceFor`), stored as priced, and adding up from quote to credit note.
3. **Security.** Every endpoint behind the gate or listed as public with a reason; no secret in the browser.
4. **The client's journey.** Shop, studio, quote request and tracking link, at 390×844 and 1440×900, fr and en.
5. **The admin's journeys.** Request, quote, order, production, delivery, invoice, after-sales.
6. **Speed.** Budgets that are measured first, then enforced.

## Which level for which test

Put a test at the lowest level that can prove the rule. Lower levels are faster, and their failures point at the cause.

| Level | Where | Use it for | Do not use it for |
|---|---|---|---|
| Unit | `*.test.ts` next to the code in `lib/` | Pure logic: pricing, promotions, totals, parsing, the permission matrix, formatting | Anything that needs the database or a browser |
| Property | `*.property.test.ts`, same place | Rules that must hold for every input: money, parsing hostile links | Examples with one right answer (write a unit test) |
| Source scan | e.g. `lib/auth/serverActions.test.ts` | Rules about the code itself: every server action is gated | Behaviour |
| Database | `tests/db/*.test.ts`, local Supabase | Row-level security, column grants, triggers, database functions, rate limits | UI |
| Browser | `scripts/e2e/*.mjs` | A journey a person makes, at both sizes | Rules a lower level can prove |

### Rules for each level

- **Unit and property.** No network, no clock (pass `now`), no randomness without a fixed seed. A property test prints its seed and input on failure.
- **Database.** Each test makes its own users (`makeUser`) and rows with a random tag. Never rely on rows another test made. Never point at a remote database: `tests/db/setup.ts` refuses anything but local.
- **Browser.** Wait for a condition (`wait("...")`), not a fixed time. Use `data-*` hooks, not text or CSS classes, to find elements. Run at 1440×900 and 390×844. Use synthetic data only.
- **Every new table** ships with a `tests/db` test that signs in as each role that should and should not read it (`AGENTS.md`).
- **Every new server action** is gated with `requireCan` in its first statement; `serverActions.test.ts` fails otherwise. A public one goes in its `OPEN` list with the reason it is safe.

## Known bugs

When an audit finds a bug and the fix is someone else's task:

1. File it in Linear (label Bug, plus Security, Admin, 3D or Performance).
2. Write a test that states the right behaviour, marked `it.fails` / `test.fails`, with the issue id first in its title: `it.fails("CON-99: an unknown variant is refused", ...)`.
3. Keep one assertion per pinned test, so it can only "fail" for the reason in its title.

Vitest shows the test green while the bug is there, and red the moment someone fixes it, so the fix must switch it to plain `it`. Never weaken an assertion to make a test pass; pin it instead.

Pinned today: CON-99 (4, checkout stores what it did not price). CON-101 (purchase prices readable by staff and artisans) was pinned the same way and fixed in #174; its two tests now pass as plain `test`.

## When each check runs

| Tier | When | What | Time |
|---|---|---|---|
| 1. Local | before every push | `npm run check`; `npm run test:db` when SQL changed; the `e2e:*` for what changed | 1–5 min |
| 2. Pull request | every push to a pull request | tier 1, build, `check:secrets`, browser checks without database, `test:db`, 8 database journeys | about 10 min |
| 3. Extended | nightly on `main`, 02:17 UTC (`.github/workflows/nightly.yml`) | every `e2e:*` script, both sizes, through `scripts/e2e/nightly.mjs` (keeps going after a failure) | measured per run in the run's summary; see `METRICS.md` |
| 4. Scheduled | proposed: weekly | Lighthouse on `/fr`, a product page and the studio; `npm audit`; mutation spot-check of money | to be measured |

Tier 3 runs since CON-102. Tier 4 is a proposal; its baselines are CON-103. A check moves from tier 3 to tier 2 once it has stayed green for two weeks.

## Mutation checks

A test is only worth its run time if it fails when the code is wrong. For money and access rules, prove it once by hand when the test is written: break the code on purpose, run the test, see it fail, restore. Write what was broken and what failed in the commit message (see 9a613fc and 649053b). No mutation tool is installed; add one only if hand checks stop being enough, and with the owner's yes (heavy dependency).

## Metrics

Baselines first, targets after. Numbers measured today are in `TESTING_AUDIT.md` and `METRICS.md`. Not measured yet, and needed before any target is set (CON-103):
- line coverage of `lib/` (needs `@vitest/coverage-v8`, light, dev only);
- CI duration per job and flake rate, from the last 50 runs;
- Web Vitals in the field.

Coverage is a map of what is untested, not a goal: a coverage number never replaces a rule-level test for money or access.
