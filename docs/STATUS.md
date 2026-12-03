# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Docs foundations: AGENTS.md, this docs tree, first ADRs | `docs/foundations`, PR #115 | CON-5, CON-38 | Owner approved the merge on 2026-12-03 |
| Studio: the salon room and style sets | `feat/visualizer-salon`, PR #103 | CON-26 | Open. Owner chose to wait: it adds about 90 MB of room files to git. Merge after CON-14 moves room sets out of git and the owner has looked at the preview. |
| Admin v2: five roles and permission matrix | `feat/admin-v2` (worktree `../site-admin-v2`) | CON-34 | **Frozen** until the owner releases it. Its worktree has uncommitted changes: do not touch. |

## Next, in order

1. CON-8: the room budget fails a PR in CI.
2. CON-16: put a version in the piece address format.
3. CON-7: run the database e2e tests in CI (accepted).
4. CON-14: move room sets out of git, to Supabase Storage (ADR 0003, accepted). Then PR #103 can be rebased and merged.
5. CON-17 onwards: saved designs by private link (ADR 0001, accepted).
6. CON-23 onwards: convert a web order into an atelier order (ADR 0002, accepted).
7. CON-9: measure the studio in the field.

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
- Linear app chores the Linear tool cannot do: create the initiative "Interya platform" with the six projects, and rename the team to "Interya" (keep the key `CON`). They need the Claude browser extension connected, or two minutes in the Linear app.

## Session log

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
