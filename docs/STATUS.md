# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Design document type and address codec | `alaerattale001/con-17-design-document-type-and-codec-room`, PR (see CON-17) | CON-17 | In review. Needs the owner's yes to merge. |
| Studio: the salon room and style sets | `feat/visualizer-salon`, PR #103 | CON-26 | Open. Owner chose to wait: it adds about 90 MB of room files to git. Merge after CON-14 moves room sets out of git and the owner has looked at the preview. |
| Admin v2: five roles and permission matrix | `feat/admin-v2` (worktree `../site-admin-v2`) | CON-34 | **Frozen** until the owner releases it. Its worktree has uncommitted changes: do not touch. |

## Next, in order

1. CON-14, PR #121 (CI green): owner merges, then applies the bucket migration and runs `publish.mjs --yes` (docs/runbooks/assets.md). Then PR #103 can be rebased and merged.
2. CON-17, design document: owner merges. Then CON-18 (the `designs` table) and onwards: saved designs by private link (ADR 0001, accepted).
3. CON-23 onwards: convert a web order into an atelier order (ADR 0002, accepted).
4. CON-9: measure the studio in the field.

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

### 2026-12-03 (late night)

- CON-7 (PR #119) merged. CON-14 (PR #121): CI green, waits for the owner.
- CON-17: `lib/design/document.ts`, the design document (ADR 0001). A versioned value: room, style, décor, floor, wall, wall size and `items[]` (a piece, where it hangs, its tilt). `fromAddress` reads any studio address into it, `toAddress` writes it back, `parseDocument` checks one kept as JSON with the same limits as a link. The studio hook now reads and writes the address through it.
- Proven: for every link in the fixtures, the address the studio writes is character for character the one it wrote before (a test keeps the old logic as the oracle). One fix on purpose: piece links now keep style, décor and floor (before, `?type=neon&st=riad` lost the riad style on the next change).
- Checks: `npm run check` green (60 link and document tests, room budget ok), build ok; studio e2e, studio-link e2e and price parity pass at 1440×900 and 390×844 on a local production build.
- Flaky: the first studio e2e run failed 4 camera and LED-glow checks at both sizes; the rerun passed all. Logged as a Backlog issue.
- Next step: owner merges the CON-17 PR; then CON-18.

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
