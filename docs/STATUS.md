# Status

What comes next, what is blocked, and where the live database stands. This file changes rarely: **do not add a session note here.**

- **What is in flight right now:** Linear, team `CON`, states In Progress and In Review; open pull requests with `gh pr list`.
- **Hand-overs:** one new file per session in `status/log/`, named `<yyyy-mm-dd>-con-<n>.md` (add `-2`, `-3` for a second one the same day). Newest first: `ls -r docs/status/log`. Template: `status/log/TEMPLATE.md`. Older notes: `status/log/2026-12-10-archive.md`.
- Why: when every session wrote at the top of this file, every pair of open pull requests conflicted here (CON-107, ADR 0012). `npm run check` fails if a session note is added back.

Merges to `main`: the owner gave a standing yes (2026-12-06). Merge once CI is green and the PR's own "before merge" steps are done. Remote databases, secret keys and production data still need a yes each time.

## Live database

The live database ("Interya") has every migration in `main`, up to `20261231000110_assistant_start` (CON-434), applied on 2026-12-23 before PR #515 merged, with the owner's yes, after a dry run that listed only it; afterwards `migration list` shows local and remote matching for all 82 versions, and only the server may run the new function. A new migration takes a number above 110: there is no 096, 097 or 099 to 109 on it. `20261231000098_artisan_work_lists` (CON-435) was applied the same day before PR #508 merged, with the owner's yes, after a dry run that listed only it. `20261231000095_cron_tickets` (CON-433) was applied the same day before PR #505 merged, with the owner's yes, after a dry run that listed only it. With the same yes, its 15-minute schedule was started (`runbooks/cron.md`); the check of its first week is due on 2026-12-30. `20261231000094_assistant_messages_exact` (CON-334) was applied on 2026-12-23 before PR #496 merged, with the owner's yes, after a dry run that listed only it. `20261231000093_assistant_costs` (CON-341) and `20261231000092_assistant_storage` (CON-333), applied after PR #498 merged, went in on 2026-12-23 with the owner's yes, each after a dry run that listed only it. Before them, `20261231000091_hero_film` (CON-424) went in before PR #491 merged, with the owner's yes. `20261231000090_activity_via` (CON-332) was applied on 2026-12-22 before PR #494 merged; there is no 089, renumbered to 091 because 090 went first. Before them, `20261231000088_review_photos_purge` (CON-411) was applied on 2026-12-22 with the owner's yes, after PR #475 merged and a dry run that listed only it; afterwards `migration list` shows local and remote matching for every version. Earlier that day, `20261231000087_review_photos` (CON-387) went the same way, after PR #469. Before that, `20261231000061_request_rate_per_device` (CON-402) and `20261231000051_forms_rate_per_device` (CON-394) were applied on 2026-12-21 with the owner's yes, after PR #438 merged and a dry run that listed only them; afterwards `migration list` shows local and remote matching for every version. Earlier on 2026-12-21, `20261231000041_order_idempotency` (CON-393) went the same way. `20261231000031_product_photos_read` (CON-353) was applied on 2026-12-20 with the owner's yes, after a dry run that listed only it. Before that, `20261231000012_enter_request` (CON-313): its two, `20261231000011_request_channels` and `20261231000012_enter_request`, were applied on 2026-12-19 under the owner's standing yes, before PR #380 merged, after a backup (schema, roles and data, outside the repo) and a dry run that listed only them; afterwards `request_source` has the three new values and `enter_request` is granted to signed-in users only. Earlier: `20261231000001` (CON-310) is there too, and `20261230000001_shop_receipts` (CON-298) was applied on 2026-12-18 with the owner's yes, before its PR #374 merged: backup dumped first, the dry run listed only it, and afterwards the table has row-level security, the `receipts` bucket is private, and the public schema has 110 policies (109 before). The last two were applied on 2026-12-17 with the owner's standing yes, after a backup, a rehearsal on a restored copy of live and a dry run that listed only them (`docs/status/log/2026-12-17-con-21.md`). The demo database was not changed: its migration history has diverged from `main` (6 versions from 2026-12-05/06 that `main` does not have, CON-54).

## Next, in order

0. Launch and handover to the client: follow `runbooks/launch.md` (CON-324). Feature freeze until the client signs off.
   After launch, the plan for smoothness, design, speed and load is `plans/2026-12-20-premium-fast-real.md` (six Linear projects, CON-363 to CON-393).
1. Finish what is in review before starting new work: CON-53 (room files, PR #283).
2. Prove the 2026-12-16 admin merges on `main`: CON-226 (the two checks that fail on Windows), then CON-232 (rerun the browser checks left open by CON-173 to CON-182).
3. Admin enterprise redesign, one slice per PR (spec `specs/2026-12-15-admin-ux-review.md`, CON-180). Slices 1 and 2 (CON-181, CON-182) are merged. Next: CON-183 (request and order pages), which CON-185 and CON-186 wait on; CON-184 (quote editor) and CON-187 (dashboard) can go in parallel.
4. CON-62: the studio's two-week field baselines. Counting started on 2026-12-09; run the queries in `docs/quality/METRICS.md` on 2026-12-23, after checking that `studio_perf` events with `env = 'production'` exist.

## Linear map

All work is in Linear, team `CON`, under the initiative "Interya platform". Projects:

| Project | What it holds |
|---|---|
| Foundations | Git safety, docs, runbooks, CI gates, test flakes, backups |
| Admin redesign | The admin's look and journeys, slice by slice (CON-180 and on) |
| Commerce to atelier bridge | Web order to atelier order, checkout, payments |
| Prices and promotions | Prices and discounts the owner runs from the admin |
| Design persistence and configurator | Saved designs, versions, quotes from a design |
| 3D visual quality | The studio: views, shapes, frames, photo export |
| Interya — Catalogue Asset Production | The real catalogue, option rules, configuration pictures |
| Code & UI/UX review follow-ups | Findings of the 2026-12-15 reviews (`reviews/`) |
| Admin v2 | Roles and permissions, frozen on `feat/admin-v2` until the owner releases it (CON-34) |
| Backlog and ideas | Not yet planned |

Linear documents in project "Foundations": "Strategy summary", "How to pick up work", "Glossary".

## Blocked, or waiting for the owner

- Sentry (CON-105): code is ready and does nothing until the owner adds `NEXT_PUBLIC_SENTRY_DSN` in Vercel; `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` add readable stack traces (`docs/admin-setup.md`).
- Rewriting git history to drop the old room files: not planned (ADR 0003). Needs a yes if ever wanted.
- CON-79 promotions (live): the three "proposed" rules in ADR 0006 (rounding, estimate range, 90 % cap) still want the owner's look. Since CON-81 the whole site shows a live promotion; a start shows within 5 minutes (cache), CON-80 makes it immediate.
- Demo database: its history still differs from `main` (6 versions `main` lacks, 29 of `main`'s missing; read-only check 2026-12-15, CON-54). Reconciling it needs the owner's yes and the owner's decision on what the demo is for.
- Owner input the site waits on: the e-mail records for `interya.ma` at Resend (CON-116; the domain itself is live), the atelier's legal identifiers (CON-117), payment terms, delivery prices and lead times (CON-118), the real catalogue (CON-167), Apple Pay and Google Pay at the bank (CON-224).
