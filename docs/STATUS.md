# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Database e2e in CI | `alaerattale001/con-7-run-database-e2e-tests-in-ci`, PR #119 | CON-7 | In review, CI green. Needs the owner's yes to merge. |
| Studio: the salon room and style sets | `feat/visualizer-salon`, PR #103 | CON-26 | Open. Owner chose to wait: it adds about 90 MB of room files to git. Merge after CON-14 moves room sets out of git and the owner has looked at the preview. |
| Saved designs: `designs` table, private-token functions, RLS | `alaerattale001/con-18-designs-table-with-row-level-security`, PR (see Linear CON-18) | CON-18 | In review. Local only; applying it to demo or live is the owner's step. |
| Admin v2: five roles and permission matrix | `feat/admin-v2` (worktree `../site-admin-v2`) | CON-34 | **Frozen** until the owner releases it. Its worktree has uncommitted changes: do not touch. |

## Next, in order

1. CON-7: owner merges PR #119.
2. CON-14: move room sets out of git, to Supabase Storage (ADR 0003, accepted). Then PR #103 can be rebased and merged.
3. CON-17 onwards: saved designs by private link (ADR 0001, accepted).
4. CON-23 onwards: convert a web order into an atelier order (ADR 0002, accepted).
5. CON-9: measure the studio in the field.

## Linear map

All work is in Linear, team `CON`. Projects:

| Project | Issues |
|---|---|
| Foundations | CON-5 to CON-14, CON-38 |
| Design persistence and configurator | CON-15 to CON-21 |
| Commerce to atelier bridge | CON-22 to CON-25 |
| 3D visual quality | CON-26 to CON-33 |
| Admin v2 (frozen) | CON-34 to CON-36 |
| Backlog and ideas | CON-37 |

Linear documents in project "Foundations": "Strategy summary", "How to pick up work", "Glossary".

## Blocked, or waiting for the owner

- Admin v2 (CON-34): frozen; its uncommitted changes are the owner's to decide.
- Rewriting git history to drop the old room files: not planned (ADR 0003). Needs a yes if ever wanted.

## Session log

### 2026-12-03 (late night, CON-18)

- New migration `20261215000001_designs.sql`. Visitors reach a design only by its 64-hex token, through `save_design`, `open_design` and `update_design`. The team can read designs but not write them. Saves are rate-limited per visitor and site-wide.
- `tests/db/designs.test.ts`: 8 cases, all pass. They caught a real hole: the shape check returned null for a document with no `items`, and a null check lets the row in. Fixed with `coalesce(…, false)`, and the rule is now in `docs/runbooks/db.md`.
- How it was tested: the Mac disk was nearly full, so there was no room for a second local Supabase. The migration was applied to the shared local database for the test run, then dropped again, so the shared DB is as before.
- `lib/db/types.ts` was edited by hand for the new table and functions. Regenerating from the shared DB would have pulled in other branches' schema.
- Next step: CON-19, the studio's "save my design" button (server action, `ipHash`, `parseDocument`). It needs CON-17 (PR #122) merged first.

### 2026-12-03 (night)

- PR #117 (CON-16) merged with the owner's yes.
- CON-7, PR #119: new CI job "database e2e" starts a local Supabase, seeds the logins, runs `test:db`, builds, then `e2e:shop`, `e2e:price` and `e2e:quotes`. About 13 minutes, in parallel with "check" (about 15), so a PR takes no longer.
- `e2e:quotes` was stale (the studio's quote button had changed); fixed. Passes at 1440 and 390 locally and in CI.
- Gap found and closed: with the server charging 100 MAD more than the page showed, the database job still passed. `e2e:shop` now reads the stored order subtotal from the local database and compares it with the page. Proven in CI: red with the wrong price, green after the revert.
- Next step: owner merges PR #119. Then CON-14.

### 2026-12-03 (evening)

- PR #115 merged (docs). Owner created the Linear initiative and renamed the team to "Interya"; all six projects are now in the initiative.
- CON-8: CI runs `node scripts/rooms/budget.mjs` after typecheck.
- PR #116 (CON-8) merged with the owner's yes.
- CON-16: `lib/linkVersion.ts`. No `v` in an address means version 1; writers leave `v` out while it is the only version. Golden tests in `lib/linkFormat.golden.test.ts`, snapshot recorded before the change.
- Note: someone else had uncommitted admin redesign work in the main checkout (astryx, ADR 0004, `components/admin/`). Not touched, not committed.
- Next step: owner reviews and merges the CON-16 PR. Then CON-7.

### 2026-12-03 (later)

- Owner decisions:
  - Merge PR #115. PR #103 waits.
  - ADR 0001, 0002 and 0003 accepted. Database e2e in CI (CON-7) accepted.
- Done:
  - Deleted 39 local branches whose work is on GitHub (CON-12). The list with their last commits is in `.git/deleted-branches-2026-12-03.txt`.
  - Onboarding issues CON-1 to CON-4 cancelled.
- Not done: the Linear initiative and team rename (browser extension not connected).
- Next step: CON-8, on a new branch from `origin/main`.

### 2026-12-03

- Done:
  - Strategy approved by the owner.
  - Git safety check (CON-6):
    - `feat/visualizer-salon` is pushed and matches the remote.
    - Local `main` is fast-forwarded to `origin/main`.
  - `docs/foundations`: AGENTS.md is the one rules file for every AI and person, CLAUDE.md points to it, this docs tree exists. PR #115.
  - Linear setup (CON-38): labels, six projects with milestones, issues CON-5 to CON-37 with "blocked by" links, three documents. `docs/TODO.md` now points to Linear.
