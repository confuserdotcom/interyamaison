# Release: from a branch to the live site

## Who may do what

| Step | Anyone working on the repo (people and AIs) | Owner only |
|---|---|---|
| Create a branch, commit, push the branch | yes | |
| Open a pull request | yes | |
| Merge into `main` | | yes |
| Deploy to production | | yes |
| Run a migration on the demo or live database | | yes |

## Steps

1. **Branch from an up-to-date `main`.** Use the name Linear gives the issue:
   ```bash
   git fetch origin
   git switch -c <linear-branch-name> origin/main
   ```
2. **Work and commit.** Commit messages say what changed and why, e.g. `feat(studio): save a design by link`.
3. **Check locally:** `npm run check`, then the e2e tests for what you touched (`testing.md`).
4. **Push and open the pull request:**
   ```bash
   git push -u origin HEAD
   gh pr create --fill
   ```
   Put the Linear issue id (e.g. `CON-12`) in the title or body. Linear then links them on its own.
5. **CI runs** (`.github/workflows/ci.yml`): lint, types, unit tests, build, and browser checks at both sizes. It must be green.
6. **A preview, only when someone needs to look.** Vercel no longer builds a preview for every branch (CON-257). With several sessions pushing, previews used up the daily deployment limit: pull requests showed a red "Vercel: Deployment rate limited" that meant nothing, and the previews took quota that the production deploy needs. `vercel.json` (`git.deploymentEnabled`) deploys only `main` (production), `feat/admin-v2` (the client demo) and branches named `preview/…`. When the owner has to see a change (a payment screen, a look), push the same commit under a preview name and send the link Vercel gives:
   ```bash
   git push origin HEAD:preview/con-<n>
   ```
   Check it on a phone and a desktop, in fr and en. Once the pull request is merged, delete that branch: `git push origin --delete preview/con-<n>`.
   On a branch that does deploy, a push that changes only `docs/` or the markdown in the top folder (`AGENTS.md`, `README.md`…) still builds no preview (`scripts/vercel/ignore-build.mjs`, set as `ignoreCommand` in `vercel.json`). Production always builds. Vercel shows such a push as "Canceled" with "Ignored Build Step".
7. **The owner reviews and merges.** Merging into `main` deploys to production on Vercel.
8. **If the change has a migration,** it goes to the live database with the owner's yes (steps in `db.md`). Apply it *before* merging code that breaks without it. If the code still works without it (a new table no page uses yet, or a page that hides the feature when the column is missing), apply it right after the merge.
9. **After the deploy,** look at Sentry for new errors in the first hour, and open the changed pages on the live site.

## Stacked pull requests

A pull request can be based on another branch instead of `main`, when it builds on work still in review.

- **Before merging the lower one, point the upper one at `main`:** `gh pr edit <upper> --base main`. Merging with `--delete-branch` deletes the lower branch, and GitHub then *closes* every pull request based on it. It does not move them.
- If that happened anyway: push the deleted branch back (`git push origin <sha>:refs/heads/<branch>`), reopen the pull request, point it at `main`, delete the branch again. Then push a commit, or CI does not run on it.
- After the lower one is merged, merge `main` into the upper branch (never rebase and force-push), then wait for CI again.

## Rolling back

- **Code:** in Vercel, Deployments, pick the previous production deploy, "Promote to Production". It takes a minute. Then revert the pull request on GitHub (`Revert` button), so `main` matches.
- **Database:** migrations are not undone automatically. Write a new migration that reverses the change, and test it locally first. Supabase Pro keeps daily backups for the live project.

## Release gates

The full list of checks that must be green is in `../quality/RELEASE_GATES.md`.
