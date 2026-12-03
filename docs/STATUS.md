# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Docs foundations: AGENTS.md, this docs tree, first ADRs | `docs/foundations`, PR #115 | CON-5, CON-38 | PR open, waiting for the owner |
| Studio: the salon room and style sets | `feat/visualizer-salon`, PR #103 | CON-26 | PR open, waiting for the owner |
| Admin v2: five roles and permission matrix | `feat/admin-v2` (worktree `../site-admin-v2`) | CON-34 | **Frozen** until the owner releases it. Its worktree has uncommitted changes: do not touch. |

## Next, in order

1. CON-8: the room budget fails a PR in CI. No owner decision needed.
2. CON-16: put a version in the piece address format. No owner decision needed.
3. Owner decisions, each unblocks a chain of work:
   - CON-15: ADR 0001, saved designs by private link → unblocks CON-17 to CON-21.
   - CON-22: ADR 0002, shop-to-atelier bridge → unblocks CON-23 to CON-25.
   - CON-11: ADR 0003, room sets out of git → unblocks CON-14.
   - CON-7: run the database e2e tests in CI (CI gets slower).
4. CON-9: measure the studio in the field.

## Linear map

All work is in Linear, team `CON`. Projects (to be grouped under the initiative "Interya platform", which the owner creates in the Linear app):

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

- ADR 0001 (CON-15), 0002 (CON-22), 0003 (CON-11): status Proposed, need a yes.
- Rewriting git history to drop the old GLBs: needs a yes, and is not required.
- Admin v2 (CON-34): frozen; its uncommitted changes are the owner's to decide.
- Create the Linear initiative "Interya platform" and add the six projects (the Linear tool cannot do it).
- Rename the Linear team to "Interya", and archive its onboarding issues CON-1 to CON-4: need a yes.
- 16 merged local branches could be deleted (CON-12). Needs a yes. Nothing was deleted.

## Session log

### 2026-12-03

- Done:
  - Strategy approved by the owner.
  - Git safety check (CON-6):
    - `feat/visualizer-salon` is pushed and matches the remote.
    - Local `main` is fast-forwarded to `origin/main`.
    - All 16 local branches that are ahead of `main` belong to merged PRs.
  - `docs/foundations`: AGENTS.md is the one rules file for every AI and person, CLAUDE.md points to it, this docs tree exists. PR #115.
  - Linear setup (CON-38): labels, six projects with milestones, issues CON-5 to CON-37 with "blocked by" links, three documents. `docs/TODO.md` now points to Linear.
- Not done: the initiative (owner, in the Linear app).
- Next step: CON-8 (room budget in CI), on a new branch from `origin/main`.
