# Interya docs: start here

This folder is enough to pick up the work without anyone's help, whether you are the owner, a developer who is new to the repo, or an AI (Claude, Codex, Cursor and others).

**Just want to change something?** [`HANDBOOK.md`](HANDBOOK.md) answers "I want to…" for every part of the app. To read all the docs in a browser: `npm run docs`, then http://localhost:4000.

## Reading order for a newcomer

1. `../AGENTS.md`: the working rules. Read it once in full.
2. `STATUS.md`: what comes next, what is blocked, the live database. In flight: Linear and `gh pr list`. Session hand-overs: `status/log/`, one file each.
3. `GLOSSARY.md`: the words used here (devis, acompte, SAV, tier, riad, and so on).
4. `architecture/overview.md`: the ten parts of the system and how a client's order moves through them.
5. `runbooks/setup.md`: from a fresh machine to the site running locally.
6. `runbooks/testing.md`: every check, what it proves, and how to read a failure.

Then read whatever the Linear issue you picked up points to.

## Map

| Where | What it holds |
|---|---|
| `STATUS.md` | Next, blocked, live database. Changes rarely; no session notes. |
| `status/log/` | One hand-over file per session, `<yyyy-mm-dd>-con-<n>.md`. |
| `GLOSSARY.md` | Business and technical words in plain language. |
| `runbooks/` | Step-by-step guides with commands you can copy and paste: setup, testing, release, launch and handover (`launch.md`), assets, db, the timed work's schedule (`cron.md`), backups and restore, load (the traffic we must hold, `load.md`), the admin assistant's eval (`assistant-eval.md`), Sentry, troubleshooting, the local image studio on a developer's laptop (`imagegen.md`), and the atelier's photo shoot, in French (`photo-shoot.md`). |
| `architecture/overview.md` | The systems, the client's journey, and the main data. |
| `architecture/commands.md` | Admin commands: each admin action written once, for the screens and the assistant; how to write one and move a screen action onto it. |
| `architecture/assistant.md` | The admin assistant: how one message is answered, its tools, and the rules that are easy to break (frozen prompt, read only). |
| `architecture/decisions/0030-admin-assistant.md` | The admin assistant: what it may do alone, what waits for a tap, what it never does, and how its token bill stays small. |
| `security/assistant.md` | Security review of the admin assistant: what was tried, what is sent to the AI provider, what is still open. |
| `architecture/decisions/` | ADRs: one page per decision that is hard to undo. `0000-template.md` is the form. |
| `quality/QUALITY_MODEL.md` | What "good" means here, and the full definition of done. |
| `quality/RELEASE_GATES.md` | The checks that must pass before a merge and before a deploy. |
| `quality/METRICS.md` | The numbers we have measured, and the ones we still need to measure. |
| `quality/redesign-proof.md` | How we prove the "Real, not template" redesign works: the blind 5-second test, the click-through numbers, and the results (CON-376). |
| `quality/TESTING_AUDIT.md` | What each part of the system is checked by today, measured, with the gaps and known bugs. |
| `quality/TESTING_STRATEGY.md` | Which level a test goes at, how known bugs are pinned, and when each check runs. |
| `../catalogue/` (repo root) | The catalogue as three spreadsheets anyone can edit, and their plain-words guide (`README.md`). |
| `catalogue/` | The product catalogue and the configurator: audit of what exists (`AUDIT.md`), the mirror products as the code has them (`PRODUCTS.md`), how to add a product, a size, a finish or an option without code (`ADDING.md`), the questions for the atelier that turn the test data into the real catalogue (`OWNER_QUESTIONS.md`), the picture round trip: worklist, Blender renderer, batch format, test renders (`RENDERS.md`, ADR 0015), and the Stage 2 design for configuration, pictures, preview, option rules, prices and the admin editor (`ARCHITECTURE.md`, with ADR 0014). |
| `3d/platform.md` | The 3D studio: how it works, what is missing, where it is going. |
| `DESIGN.md` | The visual rules for anything a person sees. |
| `admin-setup.md` | Setting up Supabase and Vercel for the admin, and what each admin phase does. |
| `shop-setup.md` | Setting up the shop and payments. |
| `ai.md` | The AI features, which keys switch them on, and how to change provider. |
| `owner-demo.md` | How the owner shows the demo. |
| `specs/` | Design documents written before building a feature (dated). |
| `plans/` | Step-by-step build plans for a feature (dated). |
| `perf/` | Performance measurements (dated), with the method used. |
| `reviews/` | Whole-repo reviews (dated). Each finding became a Linear issue in "Code & UI/UX review follow-ups". |
| `TODO.md` | Old idea list. New ideas go to Linear, project "Backlog and ideas". |

## Where things are tracked

- **Work:** Linear, team `CON`, initiative "Interya platform". One issue per pull request.
- **Decisions:** `architecture/decisions/`, not chat history and not an AI's memory.
- **State of play:** `STATUS.md`.

## Keeping these docs true

- When you change how something works, update its doc in the same pull request.
- If a doc is wrong and you cannot fix it now, open a Linear issue with the label `Docs`.
- Dates are written in full (2026-12-03), never "yesterday" or "next week".
