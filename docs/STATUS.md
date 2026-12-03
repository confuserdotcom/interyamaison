# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Room budget fails a PR in CI | `alaerattale001/con-8-…` | CON-8 | PR open |
| Admin redesign, stage 1: audit, ADR 0004, Tailwind + Astryx setup, shared kit | `alaerattale001/con-39-admin-kit` (worktree `../site-con-39`) | CON-39 | PR open |
| Studio: the salon room and style sets | `feat/visualizer-salon`, PR #103 | CON-26 | Open. Owner chose to wait: it adds about 90 MB of room files to git. Merge after CON-14 moves room sets out of git and the owner has looked at the preview. |

## Next, in order

0. CON-40: admin redesign stage 2 (shell, 5-entry navigation, Today, Bklit dashboard, redirects). Then one area per PR (spec `specs/2026-12-03-admin-redesign.md`).
1. CON-16: put a version in the piece address format.
2. CON-7: run the database e2e tests in CI (accepted).
3. CON-14: move room sets out of git, to Supabase Storage (ADR 0003, accepted). Then PR #103 can be rebased and merged.
4. CON-17 onwards: saved designs by private link (ADR 0001, accepted).
5. CON-23 onwards: convert a web order into an atelier order (ADR 0002, accepted).
6. CON-9: measure the studio in the field.

## Linear map

All work is in Linear, team `CON`. Projects:

| Project | Issues |
|---|---|
| Foundations | CON-5 to CON-14, CON-38 |
| Design persistence and configurator | CON-15 to CON-21 |
| Commerce to atelier bridge | CON-22 to CON-25 |
| 3D visual quality | CON-26 to CON-33 |
| Admin v2 (merged, #114) | CON-34 to CON-36 |
| Admin redesign | CON-39 onwards |
| Backlog and ideas | CON-37 |

Linear documents in project "Foundations": "Strategy summary", "How to pick up work", "Glossary".

## Blocked, or waiting for the owner

- Rewriting git history to drop the old room files: not planned (ADR 0003). Needs a yes if ever wanted.

## Session log

### 2026-12-03 (night): admin redesign, stage 1 (CON-39)

- Owner: the admin is ugly and hard to use. Decisions: Astryx components, Tailwind 4, Bklit charts, `motion`; atelier and web shop merge into one Inbox and one Orders list; ship one area per PR. PR #114 (Admin v2) and #116 (CON-8) merged.
- Done on `alaerattale001/con-39-admin-kit`, in its own worktree `../site-con-39` so it never mixes with other sessions' work in `site/`:
  - ADR 0004 and the spec `specs/2026-12-03-admin-redesign.md` (audit, principles, motion, target navigation).
  - Tailwind 4 and the Astryx Interya theme, loaded only by `app/admin/layout.tsx`.
  - Kit in `components/admin/ui/` with pure helpers in `lib/admin/ui/` (tested).
  - Phone touch targets: Astryx controls grow to 44 px under 640 px wide (`app/admin/astryx.css`). Old `admin.css` form rules skip Astryx fields.
- Not done: the command palette (moves with the shell, CON-40). No page uses the kit yet.
- Note: branch `alaerattale001/con-39-admin-redesign-foundation` holds the CON-16 commits made from `site/`; it is not the CON-39 branch.

### 2026-12-03 (evening)

- PR #115 merged (docs). Owner created the Linear initiative and renamed the team to "Interya"; all six projects are now in the initiative.
- CON-8: CI runs `node scripts/rooms/budget.mjs` after typecheck.
- Next step: CON-16 (version in the piece address format).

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
