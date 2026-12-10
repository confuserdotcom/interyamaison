<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Interya: instructions for anyone working on this repo

This file is for any AI (Claude, Codex, Cursor, Gemini) and for people. It is the one place where the working rules live. `CLAUDE.md` only points here.

Start with `docs/README.md` (map of the docs), then `docs/STATUS.md` (what comes next, what is blocked). What is in flight lives in Linear (In Progress, In Review) and `gh pr list`.

## The one principle: quality

Quality, quality, quality. The devil is in the details: a client feels the sum of small things, not the big features. So, on every change:
- Finish it. No loose ends, no "good enough for now" without a Linear issue that says what is left.
- Check the small things: spacing, wording in fr and en, empty and error states, the phone layout, keyboard focus, loading, the 390 px screen, the slow network.
- Leave the place cleaner than you found it: remove dead code, stale comments and temporary files you made; fix the typo next to your line.
- Prove it. A test, a screenshot or a command output, never "should work".
- When speed and quality pull apart, quality wins (see "When goals conflict").

## What this is

Interya is an atelier in Oujda, Morocco. It makes mirrors, LED neon, wood walls, wallpaper and art, and takes made-to-measure work. This repo holds:

- the public site and shop (fr and en)
- the 3D studio, where a client places a piece on a wall
- the admin the atelier runs on: requests, quotes, orders, production, deliveries, invoices and after-sales

Stack:
- Next.js 16 (App Router; `proxy.ts` replaces middleware), React 19, TypeScript, zod
- Supabase (Postgres with row-level security, Auth, Storage)
- Vercel, Sentry
- three.js through @react-three/fiber

For the shape of the system, see `docs/architecture/overview.md`.

## Where work is tracked

- **Linear**, team `CON`. Every task is an issue inside a project, and the projects sit under the initiative "Interya platform".
- Pick up an issue. The issue says why, what done looks like, and how to check it.
- If you find new work while on a task, create a Backlog issue for it. Do not fold it into your current change without saying so.

## The loop for every task

1. **Start.**
   - Run `git status` and `git log origin/<branch>..HEAD` to see uncommitted or unpushed work. Never throw it away.
   - Read `docs/STATUS.md`, the newest notes in `docs/status/log/` (`ls -r docs/status/log | head`), and the Linear issue. Move the issue to In Progress.
2. **Branch** from up-to-date `origin/main`. Use the branch name Linear gives (`git fetch origin && git switch -c <name> origin/main`).
3. **Decide before building.** If the change is hard to undo (data model, storage, payments, a new dependency), write an ADR first in `docs/architecture/decisions/`.
4. **Build.** Where the logic is pure, write the test first. Follow `docs/DESIGN.md` for anything visible.
5. **Check.** Run `npm run check`, then the e2e tests that cover what you touched, at 1440×900 and 390×844 (see `docs/runbooks/testing.md`).
6. **Ship.** Push and open a PR that links the Linear issue (put the issue id, e.g. `CON-12`, in the PR title or body). Move the issue to In Review.
7. **Hand over.** Every session ends with this, even an unfinished one:
   - A comment on the Linear issue covering: what was done, what was not, the commands run with their results, the PR link, and **the exact next step**.
   - A new hand-over file, `docs/status/log/<yyyy-mm-dd>-con-<n>.md`, copied from `TEMPLATE.md` there. Never write a session note into `docs/STATUS.md` and never edit another session's file: one shared file made every pull request conflict (ADR 0012). `npm run check` enforces it. Edit `docs/STATUS.md` only when "Next, in order", "Blocked" or the live database line really change.
   - Any lasting decision written down in the repo (an ADR or a doc). Nothing that matters may live only in a chat or an AI's private memory.

## Ask the owner first

These need a yes from the owner each time:

- merging to `main`, or deploying to production
- running migrations against any remote database (demo or live), or editing data there
- deleting branches, worktrees or files you did not create
- rewriting git history or force-pushing
- adding a heavy dependency
- changing prices, pricing rules or payment flows
- touching `feat/admin-v2` or its worktree (`../site-admin-v2`), until the owner releases it
- anything that sends messages to real clients (e-mail, WhatsApp, push)

Allowed without asking: work on a feature branch, commits, local tests, the local database, pushing a feature branch, opening a PR, and updating your own Linear issue.

## When goals conflict

Apply these in order:

1. data safety
2. correct prices and money
3. security
4. the client's journey working
5. speed
6. new features

## House rules

- **The server prices everything.** `lib/shop/pricing.ts` `priceFor` is the only price function. Never compute a price anywhere else.
- **No secrets in the repo, the database or chats.** `.env.local` is local only, and real keys live in Vercel. `npm run check:secrets` after a build proves no server key reached the browser.
- **Every table has row-level security.** A new table ships with its policies and a `npm run test:db` test.
- **Text comes in fr and en.**
- **Accessibility:** keyboard, screen reader, and touch targets of 44 px or more on phone.
- **3D room sets stay within budget.** `node scripts/rooms/budget.mjs` runs inside `npm run check`.
- **Write for the next person.** Use plain words, comments that say why, and commands that can be copy-pasted.

## Definition of done

`docs/quality/QUALITY_MODEL.md` holds the full list. The short version:
- Types and input checks at every boundary.
- Tests at the right level, and the gates in `docs/quality/RELEASE_GATES.md` all green.
- Checked on phone and desktop, in fr and en.
- Docs and ADR updated, hand-over file in `docs/status/log/`.
- The Linear issue carries the handover comment.
