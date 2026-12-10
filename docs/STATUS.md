# Status

What comes next, what is blocked, and where the live database stands. This file changes rarely: **do not add a session note here.**

- **What is in flight right now:** Linear, team `CON`, states In Progress and In Review; open pull requests with `gh pr list`.
- **Hand-overs:** one new file per session in `status/log/`, named `<yyyy-mm-dd>-con-<n>.md` (add `-2`, `-3` for a second one the same day). Newest first: `ls -r docs/status/log`. Template: `status/log/TEMPLATE.md`. Older notes: `status/log/2026-12-10-archive.md`.
- Why: when every session wrote at the top of this file, every pair of open pull requests conflicted here (CON-107, ADR 0012). `npm run check` fails if a session note is added back.

Merges to `main`: the owner gave a standing yes (2026-12-06). Merge once CI is green and the PR's own "before merge" steps are done. Remote databases, secret keys and production data still need a yes each time.

## Live database

The live database ("Interya") now has every migration in `main`, up to `20261220000001`. Since then `20261220000101_admin_prefs` (CON-91) was applied on 2026-12-10 with the owner's yes. That version is already recorded in the live `schema_migrations`. The demo database was not changed: its migration history has diverged from `main` (CON-54).

## Next, in order

1. Admin redesign, one area per PR (spec `specs/2026-12-03-admin-redesign.md`): CON-42 part 2 (one Orders list) in review, then CON-43 the rest.
2. CON-82: retire the separate "Commandes boutique" list once the one Orders list has a "Site" filter.
3. CON-53: take the room files out of `public/rooms/` (ADR 0003, step 4).
4. CON-54: the owner decides what the demo database is for, then it is brought in line with `main`.
5. CON-62: the studio's two-week field baselines. Counting started on 2026-12-09; run the queries in `docs/quality/METRICS.md` on 2026-12-23, after checking that `studio_perf` events with `env = 'production'` exist.

## Linear map

All work is in Linear, team `CON`. Projects:

| Project | Issues |
|---|---|
| Foundations | CON-5 to CON-14, CON-38 |
| Design persistence and configurator | CON-15 to CON-21 |
| Commerce to atelier bridge | CON-22 to CON-25 |
| 3D visual quality | CON-26 to CON-33, CON-47, CON-48 |
| Admin v2 (merged, #114) | CON-34 to CON-36 |
| Admin redesign | CON-39 onwards |
| Backlog and ideas | CON-37 |

Linear documents in project "Foundations": "Strategy summary", "How to pick up work", "Glossary".

## Blocked, or waiting for the owner

- Sentry (CON-105): code is ready and does nothing until the owner adds `NEXT_PUBLIC_SENTRY_DSN` in Vercel; `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` add readable stack traces (`docs/admin-setup.md`).
- Rewriting git history to drop the old room files: not planned (ADR 0003). Needs a yes if ever wanted.
- CON-79 promotions (live): the three "proposed" rules in ADR 0006 (rounding, estimate range, 90 % cap) still want the owner's look. Since CON-81 the whole site shows a live promotion; a start shows within 5 minutes (cache), CON-80 makes it immediate.
- CON-97 admin language (live): `20261221000101_admin_prefs_lang.sql` needs the owner's yes before it is applied (asked through site-1d). Until then picking a language on live shows "could not save" and nothing changes; the sidebar still loads (the layout reads `admin_prefs` with `*`).
- CON-80 promotions admin: `20261221000001_promotions_admin.sql` needs the owner's yes before it is applied to live (asked through site-1d). Until then the live page `/admin/boutique/promotions` errors, because `promotion_limits` and `promotion_results()` are missing there.
