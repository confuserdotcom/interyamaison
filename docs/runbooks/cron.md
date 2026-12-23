# The timed work: starting, checking and stopping its schedule

What it is and why: ADR 0038. The database calls `/api/cron` every 15 minutes with a one-time ticket. **Nothing is started by a migration.** Each step on live needs the owner's yes.

All commands go in the live project's SQL Editor (Supabase dashboard), which runs them as `postgres`.

## Before starting

1. The migration `20261231000095_cron_tickets` is on live (`db.md`), and the site that knows tickets is deployed.
2. Read the switches in Réglages, Automatisations with the owner. What is on, including messages to clients, will go out close to its set time instead of hours late.
3. Take the site's final address, the one that does not redirect: a redirect to another host drops the ticket.

## Start

```sql
select public.cron_start('https://<the live site>/api/cron');
```

It schedules a call every 15 minutes and makes the first one at once. Running it again replaces the schedule, for example with a new domain.

## Check

A minute later (the first answer can take up to five):

```sql
select t.made_at, t.claimed_at, r.status_code, r.timed_out, r.error_msg
  from public.cron_tickets t left join net._http_response r on r.id = t.request_id
 order by t.made_at desc limit 5;
```

`claimed_at` filled and `status_code` 200 is right. Réglages, Automatisations shows the time of the last check. Answers are kept for six hours, tickets for seven days.

| What you see | Cause | Fix |
|---|---|---|
| `claimed_at` empty, 401 or 503 | The site uses another database, or the address redirects | Start again with the right address |
| `claimed_at` empty, `error_msg` filled | The site did not answer | Look at Vercel; the next call comes by itself |
| `claimed_at` filled, 500 | The run failed | Vercel's logs and Sentry |
| No new ticket | The schedule is stopped or fails | `select * from cron.job;` and `select status, return_message from cron.job_run_details order by start_time desc limit 5;` |

The longest gap of the last seven days (the goal is under 30 minutes):

```sql
select max(gap) from (select started_at - lag(started_at) over (order by started_at) as gap
  from public.cron_runs where ok and started_at > now() - interval '7 days') g;
```

## Stop

```sql
select public.cron_stop();
```

It answers `t` if a schedule was running. The address is forgotten with it. GitHub's and Vercel's runs go on.

## A copy of the live database

- From our own backup: the schedule is not in it. If the copy becomes the live project, start it again.
- Made by Supabase (restore to a new project, a branch with data): the copy is made with the schedule running. Run `select public.cron_stop();` on the copy first. Until then its calls get 401 from the live site and do nothing.

## A week after starting

Once the gap above has stayed under 30 minutes for seven days: remove the `schedule` part of `.github/workflows/cron.yml` and keep `workflow_dispatch` (the manual start). Then update `admin-setup.md`, `ai.md`, `architecture/overview.md` and `runbooks/troubleshooting.md`, which describe both until then. Do this before making the repository private.
