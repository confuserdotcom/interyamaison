# Database: migrations, types, seed data

The database is Supabase Postgres. Its shape lives in `supabase/migrations/`, one SQL file per change, applied in name order.

## Three databases

| Database | What it is for | Who may change it |
|---|---|---|
| Local (Docker) | Your own work and tests | anyone, freely |
| Demo / test (`interya-test`) | Vercel previews and the owner's demo | **owner's yes each time** |
| Live (`interya-live`) | Real clients and real money | **owner's yes each time** |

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

## Applying migrations to demo or live (owner only)

```bash
npx supabase link --project-ref <ref>
npx supabase db push
```

- Do it on the demo database first, and check the preview.
- On live: do it before merging the code that needs the new shape.
- There is no automatic undo. A mistake is fixed with a new migration.

## Never

- Run `db reset`, `db push` or any SQL against demo or live without the owner's yes.
- Put a real key in `.env.local`, a commit or a chat.
- Turn off row-level security on a table "for now".
- Edit a migration that has already been applied anywhere other than your machine. Write a new one instead.
