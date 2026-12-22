# Database: migrations, types, seed data

The database is Supabase Postgres. Its shape lives in `supabase/migrations/`, one SQL file per change, applied in name order.

## Three databases

| Database | What it is for | Who may change it |
|---|---|---|
| Local (Docker) | Your own work and tests | anyone, freely |
| Demo (Supabase project "interya-demo") | The owner's demo. Its history has diverged from `main`: see CON-54 | **owner's yes each time** |
| Live (Supabase project "Interya") | Real clients and real money | **owner's yes each time** |

## Everyday local commands

```bash
npm run db:start          # start the local database
npm run db:reset          # wipe it and rebuild from all migrations
npm run db:seed-users     # test logins (and clears the request rate limit)
npm run test:db           # row-level security and trigger tests
npm run db:types          # regenerate lib/db/types.ts from the local database
npm run db:stop           # stop it
```

## Adding a migration

1. Create the file:
   ```bash
   npx supabase migration new <short_name>
   ```
2. Write the SQL. A new table **must** have, in the same file:
   - `alter table … enable row level security;`
   - its policies (who may select, insert, update, delete)
3. Apply it locally: `npm run db:reset`.
4. Regenerate the types: `npm run db:types`. Commit `lib/db/types.ts` with the migration.
5. Add a test in `tests/db/` that proves the policies: someone allowed can, someone not allowed cannot. Run `npm run test:db`.
6. Run the e2e for the admin area that uses it.

A migration that changes or removes data, or locks a large table, needs an ADR first.

### Data a visitor reaches by a private link

Client links (`client_links`) and saved designs (`designs`) follow one pattern. Copy it for anything new of that kind:
- The token is `public.new_token()`: 64 hex characters, 256 bits. The column has `check (token ~ '^[0-9a-f]{64}$')` and `unique`.
- Visitors have no select policy on the table. They go through `security definer set search_path = ''` functions that take the token and return nothing for a wrong one.
- Public functions that write are rate-limited with `public.take_rate_limit`. Give each visitor a key from a hash of their address (`lib/requests/submit.ts` `ipHash`; never the raw address), and add a site-wide key as well.
- A check function used in a `check (...)` constraint must return false, never null: wrap it in `coalesce(..., false)`. A null check passes the constraint.

## Applying migrations to demo or live (owner's yes each time)

Before touching anything remote, read the drift without changing a thing:

```bash
node scripts/db/migration-drift.mjs --local
node scripts/db/migration-drift.mjs --remote=<ref>
```

`--local` needs the stack running (`npm run db:start`); the script asks
`scripts/db/local-status.mjs` for the real port (53322 here) and passes it with
`--db-url`, because `supabase migration list` ignores `[db] port` and would try
54322, which Hyper-V often reserves. If the stack is down it stops with the fix
instead of trying another port. A migrated stack prints "in line".
`--remote` needs `supabase login` first. Bare `--remote` means the linked project;
`--remote=<ref>` works without a link.

The tool lists and only lists: files missing on the target, versions the target has
that `main` does not, and the totals. Any target-only version means the two histories
have diverged. Stop and ask the owner; do not push.

It is written for the Supabase CLI in `package.json` (v3.2.0 on 2026-12-22), which
prints the list as JSON (`--output-format json`) and its errors as JSON on stdout; the
older table is still read. Output it cannot read, or a CLI error, stops it with the
message: it never reports "0 applied" for a list it did not understand. The files it
compares are the checkout's own, so it warns when the checkout is behind
`origin/main` (CON-413: a checkout 237 commits behind read "52 missing" on a live
database that had them all).

Run these from a clean checkout of `origin/main`, so only merged migrations go out. A separate worktree keeps the link out of your own work:

```bash
git worktree add --detach ../site-migrate origin/main
cd ../site-migrate
npx supabase link --project-ref <ref>          # the ref is in the Supabase dashboard URL
npx supabase migration list --linked           # local and remote columns must match up to the new files
npx supabase db push --linked --dry-run        # lists exactly what would run
npx supabase db push --linked --yes            # only if the dry run lists only the new files
npx supabase migration list --linked           # check: every row now has both columns
```

- If the dry run lists anything you did not expect, or `migration list` shows a remote-only version, stop and ask. It means the database and `main` have diverged.
- Two migrations with the same version number break `db push`. Check `ls supabase/migrations | tail` before naming a new one.
- For when to apply (before or after the merge), see `release.md`, step 8.
- There is no automatic undo. A mistake is fixed with a new migration.
- When done, remove the worktree: `git worktree remove ../site-migrate`.

## Never

- Run `db reset`, `db push` or any SQL against demo or live without the owner's yes.
- Put a real key in `.env.local`, a commit or a chat.
- Turn off row-level security on a table "for now".
- Edit a migration that has already been applied anywhere other than your machine. Write a new one instead.
