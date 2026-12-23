# 0038. The database wakes the site's timed work, with a one-time ticket

- Status: Accepted for building (the owner's yes, December 2026). Applying the migration on live and starting the schedule each wait for a separate yes.
- Date: 2026-12-23
- Linear: CON-433

## Context

`/api/cron` does the timed work: alerts, client reminders, the weekly summary, leftover AI photos, promotions turning, card checks. GitHub Actions is asked to wake it four times an hour. Between 19 and 22 December it did so 15 times, 2.9 to 9.6 hours apart, and its scheduled runs stop once the repository is private.

Our rule is "no secrets in the repo, the database or chats". The usual Supabase recipe keeps the shared secret in Vault, inside the database.

## Options

1. **cron-job.org.** No code, but `CRON_SECRET` then sits with another company. Good as a stopgap.
2. **`pg_cron` and `pg_net`, with `CRON_SECRET` in Vault.** Breaks the rule, and `pg_net` writes the header in a queue table that every database role can read.
3. **`pg_cron` and `pg_net`, with a one-time ticket** (chosen).

## Decision

Every 15 minutes the database makes a random ticket (256 bits), stores its SHA-256 only, and calls the site with `Authorization: Ticket <ticket>`. The route asks the database to claim it: one atomic `update`, so it works once, within two minutes. The work itself stays in `/api/cron`.

**The route.** A valid ticket or the `CRON_SECRET` bearer, which GitHub and Vercel keep using. Anything else is 401. Without `CRON_SECRET` the route answers 503 as before, also to a ticket that is not valid; a valid ticket still runs, because it proves the call comes from this site's own database and needs no secret. If the database cannot check a ticket, the ticket counts as not valid and the reason is logged.

**Who may do what.** The ticket table has row-level security, no policy and no grant. Only `postgres`, the role the schedule runs as, makes a ticket or starts and stops the schedule: not even the service role. The service role may claim, and write down a run. Every function has an empty `search_path`.

**Where the site's address comes from.** The person who starts the schedule types it: `select public.cron_start('https://<site>/api/cron')`. It has no default, and it is kept in the scheduled command and nowhere else. It is not in the migration, because every database built from the migrations (local, CI, demo) would then know the live address. It is not in a settings table, because a dump copies tables. So:

| Copy | Has the schedule? | What happens |
|---|---|---|
| Local, CI, demo, a new project: built from migrations | No | Calls nobody |
| Restored from our backup (`scripts/backup/dump.sh`) | No: checked, the dump holds no `cron.job` row | Calls nobody |
| Physical copy by Supabase (restore to a new project, branch with data; paid plans) | **Yes, active** | Calls the live site and gets 401: its tickets are not in the live database. No work runs |

The last row cannot be closed from inside the database: Supabase's own guide says such a copy is identical to the original and starts its jobs before anyone can stop them. Live is on the Free plan, which has no such copies. If that changes, run `select public.cron_stop();` on the copy first thing (`docs/runbooks/cron.md`).

**Timeouts.** `pg_net` gives up after 2 seconds by default (5 in newer versions); the route may run 300. We wait 310, only so that the answer is recorded: on Vercel, stopping a function when the caller leaves is opt-in (`supportsCancellation`), and we do not opt in. `pg_net` sends after the transaction commits, so the hash is always stored before the call, and it never retries: the next run is the retry.

**Knowing it works.** `cron_runs` has one row per run, whoever woke it. Réglages, Automatisations shows the last one that went to its end, and says so when it is over an hour old.

## Consequences

- Two extensions: `pg_cron` and `pg_net`. Supabase lets every database role use the `net` schema; it is not exposed by the API, so a visitor cannot reach it. Never write a `security invoker` function in `public` that passes a caller's address to `net`.
- A ticket waits in `net.http_request_queue` until it is sent, usually under a second. Someone who read it there could wake the timed work once, which sends nothing twice.
- Runs overlap more often (15 minutes, beside GitHub and Vercel). The ledger `automation_sends` already gives each message to one run only.
- Each wake deletes tickets and `pg_cron` history older than 7 days; each run deletes `cron_runs` older than 30 days.
- After restoring a backup into a new live project, the schedule must be started again by hand.
- If the database is down nothing wakes the site, but the work could not run either. Vercel's daily run stays.

Sources, read on 2026-12-23: [pg_net](https://supabase.com/docs/guides/database/extensions/pg_net), [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart), [jobs on a restored copy](https://supabase.com/kb/troubleshooting/how-to-stop-pg_cron-jobs-from-running-on-a-restored-project-or-branch), [Vercel request cancellation](https://vercel.com/docs/functions/functions-api-reference#cancel-requests).
