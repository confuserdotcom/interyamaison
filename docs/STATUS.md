# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Database e2e in CI | `alaerattale001/con-7-run-database-e2e-tests-in-ci`, PR #119 | CON-7 | In review, CI green. Needs the owner's yes to merge. |
| Studio P4 close-out: floor mirror, sun shadows by the hour, close-up fix, living-room throw | `chore/close-p4` (worktree `../site-close-p4`) | CON-47 | In review: PR #130. Checks green. Waiting on the owner's eye check, then the merge. |
| Studio: the salon room and style sets | PR #103, merged into `main` as `3d26533` | CON-26 | Merged. Linear still showed In Review; moved to Done on 2026-12-03. |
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
| 3D visual quality | CON-26 to CON-33, CON-47, CON-48 |
| Admin v2 (frozen) | CON-34 to CON-36 |
| Backlog and ideas | CON-37 |

Linear documents in project "Foundations": "Strategy summary", "How to pick up work", "Glossary".

## Blocked, or waiting for the owner

- Admin v2 (CON-34): frozen; its uncommitted changes are the owner's to decide.
- Rewriting git history to drop the old room files: not planned (ADR 0003). Needs a yes if ever wanted.

## Session log

### 2026-12-03 (studio, evening)

- Found the P4 close-out work on `chore/close-p4`, in a macOS temp folder with uncommitted changes. Moved the worktree to `../site-close-p4`, committed, pushed. Linear: CON-47 (the close-out) and CON-48 (lived-in looks like furnished).
- The living-room throw fell through the sofa and the floor. Cause: the shell's floor and walls face away from the room, and Blender's cloth passes through a face from its back. `drape()` now lands cloth on solid blocks behind them.
- The throw's linen scan maps pushed `living` to 5.00 / 5 MB. Colour map only now: 4.46 / 5 MB.
- Finding (CON-48): the studio looks over the back of the sofa, so lived-in cues on the sofa barely show. Lived-in cues go inside the default shot from now on.
- Checks: `npm run check` green. Studio e2e 112/112 at 1440 and 117/117 at 390; studio-link and lights-on also pass. Under heavy CPU load some timing-based checks fail now and then: evidence added to CON-45.
- PR #130 opened for CON-47, now In Review.
- Next step: the owner checks the floor mirror and the shadows by eye and gives a yes to merge PR #130. Then CON-48 room by room, in worktree `../site-con-48`.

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
