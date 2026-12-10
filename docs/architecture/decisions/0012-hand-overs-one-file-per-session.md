# 0012: Hand-overs, one file per session

Date: 2026-12-10. Status: accepted. Issue: CON-107.

## Context

Every session ended by adding its note at the top of the "Session log" in `docs/STATUS.md` and editing the "In flight" table. With several sessions working at once, every pair of open pull requests changed the same lines, so nearly every merge stopped on a conflict in that file (#177 twice, #179 on 2026-12-10). Fixing them by hand cost time and risked losing a note.

## Options

1. `.gitattributes` `merge=union` on the file. Git keeps both sides' lines, but GitHub's merge button does not use it, so pull requests still show a conflict; and union silently mixes table rows.
2. Generate `STATUS.md` from Linear and pull requests. Needs a token in CI and a new script to keep alive; the hand-over prose (what was tried, the exact next step) does not live there.
3. One new file per session, `docs/status/log/<yyyy-mm-dd>-con-<n>.md`. Two sessions never touch the same file, so git cannot conflict.

## Decision

Option 3. `docs/STATUS.md` keeps only what changes rarely: next in order, blocked, the live database line, the Linear map. What is in flight is read from Linear (In Progress, In Review) and `gh pr list`, which are always current. The old log and table are frozen in `docs/status/log/2026-12-10-archive.md`.

`scripts/check-status.mjs`, inside `npm run check`, fails when a dated session note or a "Session log" heading comes back into `docs/STATUS.md`, or a file in `docs/status/log/` is misnamed.

## Consequences

- No conflicts from hand-overs. Two notes for the same issue on the same day take `-2`, `-3`.
- Reading the latest state takes `ls -r docs/status/log | head` instead of the top of one file.
- `docs/STATUS.md` itself can still conflict when two sessions change "Next" or "Blocked" at once; that is rare and is a real disagreement worth seeing.
