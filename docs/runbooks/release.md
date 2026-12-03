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
6. **Vercel builds a preview** for the branch. Open its link and check the change on a phone and a desktop, in fr and en.
7. **The owner reviews and merges.** Merging into `main` deploys to production on Vercel.
8. **If the change has a migration,** the owner applies it to the live database *before* merging the code that needs it (see `db.md`).
9. **After the deploy,** look at Sentry for new errors in the first hour, and open the changed pages on the live site.

## Rolling back

- **Code:** in Vercel, Deployments, pick the previous production deploy, "Promote to Production". It takes a minute. Then revert the pull request on GitHub (`Revert` button), so `main` matches.
- **Database:** migrations are not undone automatically. Write a new migration that reverses the change, and test it locally first. Supabase Pro keeps daily backups for the live project.

## Release gates

The full list of checks that must be green is in `../quality/RELEASE_GATES.md`.
