# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-03

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Docs foundations: AGENTS.md, this docs tree, first ADRs | `docs/foundations` | see Linear project "Foundations" | PR open, waiting for the owner |
| Studio: the salon room and style sets | `feat/visualizer-salon`, PR #103 | project "3D visual quality" | PR open, waiting for the owner |
| Admin v2: five roles and permission matrix | `feat/admin-v2` (worktree `../site-admin-v2`) | project "Admin v2" | **Frozen** until the owner releases it. Its worktree has uncommitted changes: do not touch. |

## Next, in order

1. Linear setup: projects, labels and issues (project "Foundations").
2. Run the DB-backed e2e tests in CI (project "Foundations"). Needs the owner's yes: CI gets slower.
3. Measure Web Vitals on the studio route (project "Foundations").
4. Move the room GLBs out of git (ADR 0003, waiting for the owner).
5. The shop-to-atelier bridge (ADR 0002, project "Commerce to atelier bridge").
6. The design document and saved designs (ADR 0001, project "Design persistence and configurator").

The full roadmap is in Linear, initiative "Interya platform".

## Blocked, or waiting for the owner

- ADR 0001 (saved designs by token link), 0002 (shop-to-atelier bridge), 0003 (GLBs out of git): status Proposed, need a yes.
- Rewriting git history to drop the old GLBs: needs a yes, and is not required.
- Admin v2: frozen; its uncommitted changes are the owner's to decide.
- Rename the Linear team `CON` to "Interya", and archive its four onboarding issues: need a yes.
- Merged local branches could be deleted (16 of them; the PRs are merged). Needs a yes. Nothing was deleted.

## Session log

### 2026-12-03

- Done:
  - Strategy approved by the owner.
  - Git safety check:
    - `feat/visualizer-salon` is pushed and matches the remote.
    - Local `main` is fast-forwarded to `origin/main`.
    - All 16 local branches that are ahead of `main` belong to merged PRs.
  - Started `docs/foundations`: AGENTS.md is now the one rules file for every AI and person, CLAUDE.md points to it, and this docs tree exists. `.gitignore` no longer hides AGENTS.md and CLAUDE.md, so they are in the repo.
- Not done: Linear setup, which comes next.
- Next step: create the Linear labels, projects and issues; then open the PR for `docs/foundations`.
